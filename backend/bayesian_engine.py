"""Pure deterministic Bayesian verification engine for Pakka Reading.

Uses only the Python standard library (``math.erf`` for the normal CDF).
All explanations follow a device-first framing: blaming low battery, cuff wrap,
screen glare, or monitor drift — never blaming the health worker.
"""

from __future__ import annotations

import math
from datetime import datetime, timezone
from uuid import uuid4

from .models import (
    BayesianTrace,
    BuddyCheckResponse,
    ChecklistState,
    DeviceFlags,
    FuzzyMembership,
    MonitorRecord,
    MonitorStatus,
    NextStep,
    Urgency,
    VerifyReadingRequest,
    VerifyReadingResponse,
)

# Decision risk cutoff-flip threshold.
# Readings with P(true class flips across 140/90) >= this value warrant a Repeat
# (or Switch if the monitor itself has failed calibration / drifted).
DECISION_RISK_THRESHOLD = 0.10


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _clamp(value: float, low: float, high: float) -> float:
    if not math.isfinite(value):
        return low
    return max(low, min(high, value))


def _norm_cdf(x: float, mean: float = 0.0, std: float = 1.0) -> float:
    """Cumulative distribution function of N(mean, std^2) via math.erf."""
    if not (math.isfinite(x) and math.isfinite(mean) and math.isfinite(std)):
        return 0.5
    if std <= 1e-9:
        return 1.0 if x >= mean else 0.0
    z = (x - mean) / (std * math.sqrt(2.0))
    return _clamp(0.5 * (1.0 + math.erf(z)), 0.0, 1.0)


def _cutoff_flip_probability(
    obs_sbp: int,
    obs_dbp: int,
    true_sbp_mean: float,
    true_dbp_mean: float,
    sigma_sbp: float,
    sigma_dbp: float,
    cutoff_sbp: int,
    cutoff_dbp: int,
) -> float:
    """Probability the true reading lies on the opposite side of (cutoff_sbp / cutoff_dbp).

    Clinical hypertension rule: elevated if SBP >= cutoff_sbp OR DBP >= cutoff_dbp.
    Therefore normal (below cutoff) iff SBP < cutoff_sbp AND DBP < cutoff_dbp.
    """
    obs_above = (obs_sbp >= cutoff_sbp) or (obs_dbp >= cutoff_dbp)
    p_sbp_below = _norm_cdf(cutoff_sbp, true_sbp_mean, sigma_sbp)
    p_dbp_below = _norm_cdf(cutoff_dbp, true_dbp_mean, sigma_dbp)
    p_true_below = p_sbp_below * p_dbp_below
    p_true_above = 1.0 - p_true_below
    return _clamp(p_true_below if obs_above else p_true_above, 0.0, 1.0)


def _check_hard_vetoes(
    sbp: int,
    dbp: int,
    flags: DeviceFlags,
    pulse: int | None = None,
) -> list[str]:
    """Identify non-negotiable hardware, image-quality, or physiological vetoes."""
    vetoes: list[str] = []

    if flags.glare_score >= 0.85:
        vetoes.append("Screen glare is too strong (≥ 0.85) for the display to be read reliably.")
    if flags.blur_score >= 0.85:
        vetoes.append("Screen blur is too high (≥ 0.85) for the digits to be read reliably.")

    if flags.cuff_error:
        code = flags.cuff_error.strip().upper()
        if code in {"E1", "E2"} or code.startswith(("E1", "E2")):
            vetoes.append(
                f"Monitor reported cuff error {code} (air leak or improper cuff inflation)."
            )
        else:
            vetoes.append(f"Monitor reported device error code {code}.")

    if sbp < 50 or sbp > 300:
        vetoes.append(f"Systolic reading {sbp} mmHg is outside physiological bounds (50–300 mmHg).")
    if dbp < 30 or dbp > 200:
        vetoes.append(f"Diastolic reading {dbp} mmHg is outside physiological bounds (30–200 mmHg).")
    if dbp >= sbp:
        vetoes.append(
            f"Diastolic value ({dbp} mmHg) is greater than or equal to systolic ({sbp} mmHg)."
        )
    elif (sbp - dbp) < 10:
        vetoes.append(
            f"Pulse pressure ({sbp - dbp} mmHg) is implausibly narrow (< 10 mmHg); likely cuff artifact."
        )
    if pulse is not None and (pulse < 25 or pulse > 260):
        vetoes.append(f"Pulse rate {pulse} bpm is outside physiological bounds (25–260 bpm).")

    return vetoes


def _build_localized_speech(
    next_step: NextStep,
    sbp: int,
    dbp: int,
    urgency: Urgency,
    monitor_id: str,
) -> dict[str, str]:
    """Create natural, short device-first voice prompts in English, Hindi, and Telugu."""
    if urgency == "verified_urgent":
        return {
            "en": (
                f"Urgent reading {sbp} over {dbp} confirmed on repeat. "
                "Please refer immediately per clinic protocol."
            ),
            "hi": (
                f"दोबारा जाँच में {sbp}/{dbp} की गंभीर रीडिंग पक्की हुई है। "
                "कृपया क्लिनिक प्रोटोकॉल के अनुसार तुरंत रेफर करें।"
            ),
            "te": (
                f"మళ్ళీ చేసిన కొలతలో {sbp}/{dbp} అత్యవసర రీడింగ్ నిర్ధారించబడింది. "
                "దయచేసి క్లినిక్ నిబంధనల ప్రకారం వెంటనే రిఫర్ చేయండి."
            ),
        }

    if next_step == "Reject":
        return {
            "en": (
                f"This reading on {monitor_id} cannot be used because of a display or cuff error. "
                "Please clear the screen or reseat the cuff and take a fresh reading."
            ),
            "hi": (
                f"{monitor_id} पर स्क्रीन या कफ़ एरर के कारण यह रीडिंग इस्तेमाल नहीं हो सकती। "
                "कृपया स्क्रीन साफ करें या कफ़ ठीक से लगाकर नई रीडिंग लें।"
            ),
            "te": (
                f"{monitor_id} పై స్క్రీన్ లేదా కఫ్ లోపం కారణంగా ఈ రీడింగ్ ఉపయోగించలేము. "
                "దయచేసి స్క్రీన్ స్పష్టంగా ఉంచి లేదా కఫ్ సరిచేసి కొత్త రీడింగ్ తీసుకోండి."
            ),
        }

    if next_step == "Switch":
        return {
            "en": (
                f"Monitor {monitor_id} may have drifted from calibration near the 140 over 90 line. "
                "Please switch to a buddy-checked monitor and retake."
            ),
            "hi": (
                f"मॉनिटर {monitor_id} की कैलिब्रेशन 140/90 सीमा के पास खिसकी हुई लगती है। "
                "कृपया जाँचे हुए दूसरे मॉनिटर से दोबारा रीडिंग लें।"
            ),
            "te": (
                f"మానిటర్ {monitor_id} 140/90 పరిమితి వద్ద కొద్దిగా తప్పుగా చూపుతున్నది. "
                "దయచేసి బడ్డీ-చెక్ చేసిన మరో మానిటర్‌తో మళ్ళీ రీడింగ్ తీసుకోండి."
            ),
        }

    if next_step == "Repeat" and urgency == "high":
        return {
            "en": (
                f"High reading {sbp} over {dbp} detected. Do not dismiss it. "
                "Keep the patient seated calmly and repeat right away."
            ),
            "hi": (
                f"उच्च रीडिंग {sbp}/{dbp} मिली है। इसे नज़रअंदाज़ न करें। "
                "मरीज़ को आराम से बिठाकर तुरंत दोबारा जाँच करें।"
            ),
            "te": (
                f"అధిక రీడింగ్ {sbp}/{dbp} వచ్చింది. దీనిని విస్మరించవద్దు. "
                "రోగిని శాంతంగా కూర్చోబెట్టి వెంటనే మళ్ళీ కొలవండి."
            ),
        }

    if next_step == "Repeat":
        return {
            "en": (
                f"This reading {sbp} over {dbp} is uncertain near a decision cutoff. "
                "Please check cuff fit and battery, then take one repeat reading."
            ),
            "hi": (
                f"यह रीडिंग {sbp}/{dbp} सीमा के पास अनिश्चित है। "
                "कृपया कफ़ और बैटरी जाँचकर एक बार दोबारा रीडिंग लें।"
            ),
            "te": (
                f"ఈ రీడింగ్ {sbp}/{dbp} పరిమితి వద్ద అనిశ్చితంగా ఉంది. "
                "దయచేసి కఫ్ మరియు బ్యాటరీ తనిఖీ చేసి మరోసారి రీడింగ్ తీసుకోండి."
            ),
        }

    # Accept (normal / trusted)
    return {
        "en": f"Reading {sbp} over {dbp} on {monitor_id} is reliable and safe to accept.",
        "hi": f"{monitor_id} पर रीडिंग {sbp}/{dbp} भरोसेमंद है और इसे स्वीकार किया जा सकता है।",
        "te": f"{monitor_id} పై రీడింగ్ {sbp}/{dbp} నమ్మదగినది, దీనిని ఆమోదించవచ్చు.",
    }


def _summarize_context(
    monitor: MonitorRecord,
    checklist: ChecklistState,
    flags: DeviceFlags,
    worker_context: str,
    is_duplicate_photo: bool,
) -> str:
    parts: list[str] = [f"{monitor.label} ({monitor.sub_centre}, status: {monitor.status})"]
    if monitor.last_buddy_check_days_ago > 30:
        parts.append(f"last buddy check {monitor.last_buddy_check_days_ago}d ago")
    skipped = []
    if not checklist.rested_5_min:
        skipped.append("5-min rest")
    if not checklist.supported_back_arm:
        skipped.append("back/arm support")
    if not checklist.bare_upper_arm:
        skipped.append("bare upper arm")
    if skipped:
        parts.append("unmet setup: " + ", ".join(skipped))
    active_flags = []
    if flags.low_battery:
        active_flags.append("low battery")
    if flags.irregular_heartbeat:
        active_flags.append("irregular heartbeat")
    if flags.cuff_error:
        active_flags.append(f"cuff {flags.cuff_error}")
    if flags.glare_score > 0.35:
        active_flags.append(f"glare {flags.glare_score:.2f}")
    if flags.blur_score > 0.35:
        active_flags.append(f"blur {flags.blur_score:.2f}")
    if flags.motion_error:
        active_flags.append("motion artifact")
    if is_duplicate_photo:
        active_flags.append("duplicate photo")
    if active_flags:
        parts.append("device flags: " + ", ".join(active_flags))
    if worker_context.strip():
        parts.append(f"note: {worker_context.strip()}")
    return " | ".join(parts)


def verify_reading(
    request: VerifyReadingRequest,
    monitor: MonitorRecord,
    reading_id: str | None = None,
) -> VerifyReadingResponse:
    """Run deterministic Bayesian reliability & cutoff-flip risk verification."""
    rid = reading_id or f"RD-{uuid4().hex[:8].upper()}"
    timestamp = _now_iso()
    flags = request.flags
    checklist = request.checklist
    sbp = request.sbp
    dbp = request.dbp

    likelihood_notes: list[str] = []
    hard_vetoes = _check_hard_vetoes(sbp, dbp, flags, pulse=request.pulse)

    # 1. Prior from MonitorRecord + calibration age decay
    prior_reliable = _clamp(monitor.prior_reliable, 0.05, 0.99)
    effective_prior = prior_reliable
    sigma_sbp = max(1.5, monitor.base_sigma_sbp)
    sigma_dbp = max(1.0, monitor.base_sigma_dbp)
    bias_sbp = float(monitor.last_buddy_delta_sbp)
    bias_dbp = float(monitor.last_buddy_delta_dbp)

    if monitor.last_buddy_check_days_ago > 30:
        overdue_days = monitor.last_buddy_check_days_ago - 30
        age_decay = max(0.55, 1.0 - 0.008 * overdue_days)
        effective_prior *= age_decay
        sigma_sbp += min(6.0, 0.08 * overdue_days)
        sigma_dbp += min(3.5, 0.05 * overdue_days)
        likelihood_notes.append(
            f"Calibration check is overdue ({monitor.last_buddy_check_days_ago} days ago): "
            f"prior reliability adjusted from {prior_reliable:.2f} to {effective_prior:.2f} "
            f"and uncertainty widened."
        )

    if abs(bias_sbp) > 5 or abs(bias_dbp) > 5:
        likelihood_notes.append(
            f"Last buddy check recorded a device offset of {bias_sbp:+.0f}/{bias_dbp:+.0f} mmHg "
            f"(outside ±5 mmHg ISO 81060-2 tolerance)."
        )

    # 2. Likelihood updates from guided measurement checklist
    posterior_reliable = effective_prior
    if not checklist.rested_5_min:
        sigma_sbp += 7.5
        sigma_dbp += 4.0
        posterior_reliable *= 0.88
        likelihood_notes.append(
            "Short settle time before cuff inflation widens reading variance (+7.5/+4.0 mmHg σ)."
        )
    if not checklist.supported_back_arm:
        sigma_sbp += 6.5
        sigma_dbp += 3.5
        posterior_reliable *= 0.90
        likelihood_notes.append(
            "Unsupported arm/back position adds hydrostatic pressure noise (+6.5/+3.5 mmHg σ)."
        )
    if not checklist.bare_upper_arm:
        sigma_sbp += 8.5
        sigma_dbp += 4.5
        posterior_reliable *= 0.85
        likelihood_notes.append(
            "Cuff over sleeve dampens oscillometric pulse detection (+8.5/+4.5 mmHg σ)."
        )

    # 3. Vision & hardware flags
    if flags.low_battery:
        sigma_sbp += 4.0
        sigma_dbp += 2.5
        posterior_reliable *= 0.72
        likelihood_notes.append(
            "Low-battery icon weakens pump pressure consistency (+4.0/+2.5 mmHg σ, ×0.72 trust)."
        )
    if flags.irregular_heartbeat:
        sigma_sbp += 5.0
        sigma_dbp += 3.0
        posterior_reliable *= 0.78
        likelihood_notes.append(
            "Irregular heartbeat indicator increases oscillometric variance (+5.0/+3.0 mmHg σ, ×0.78 trust)."
        )
    if flags.motion_error:
        sigma_sbp += 4.5
        sigma_dbp += 2.8
        posterior_reliable *= 0.80
        likelihood_notes.append(
            "Motion artifact flag widened reading uncertainty (+4.5/+2.8 mmHg σ, ×0.80 trust)."
        )
    if flags.glare_score > 0.35 and flags.glare_score < 0.85:
        glare_extra = (flags.glare_score - 0.35) * 4.0
        sigma_sbp += glare_extra
        sigma_dbp += glare_extra * 0.6
        posterior_reliable *= max(0.75, 1.0 - 0.35 * (flags.glare_score - 0.35))
        likelihood_notes.append(
            f"Moderate screen glare ({flags.glare_score:.2f}) slightly reduces digit certainty."
        )
    if flags.blur_score > 0.35 and flags.blur_score < 0.85:
        blur_extra = (flags.blur_score - 0.35) * 4.0
        sigma_sbp += blur_extra
        sigma_dbp += blur_extra * 0.6
        posterior_reliable *= max(0.75, 1.0 - 0.35 * (flags.blur_score - 0.35))
        likelihood_notes.append(
            f"Moderate display blur ({flags.blur_score:.2f}) slightly reduces digit certainty."
        )

    if request.is_duplicate_photo:
        posterior_reliable *= 0.25
        likelihood_notes.append(
            "Duplicate display photo detected — the same image cannot count as a fresh or repeat reading."
        )

    # 4. Repeat reading agreement update
    repeat_disagrees = False
    if request.prior_sbp is not None and request.prior_dbp is not None:
        diff_sbp = abs(sbp - request.prior_sbp)
        diff_dbp = abs(dbp - request.prior_dbp)
        if diff_sbp <= 5 and diff_dbp <= 5:
            sigma_sbp *= 0.55
            sigma_dbp *= 0.55
            posterior_reliable = min(0.99, posterior_reliable + 0.12)
            likelihood_notes.append(
                f"Repeat reading agrees closely with prior ({request.prior_sbp}/{request.prior_dbp}, "
                f"Δ{diff_sbp}/{diff_dbp} mmHg ≤ 5): uncertainty narrowed by 45%."
            )
        elif diff_sbp > 10 or diff_dbp > 10:
            repeat_disagrees = True
            sigma_sbp *= 1.35
            sigma_dbp *= 1.35
            posterior_reliable = max(0.05, posterior_reliable * 0.72)
            likelihood_notes.append(
                f"Repeat reading disagrees with prior ({request.prior_sbp}/{request.prior_dbp}, "
                f"Δ{diff_sbp}/{diff_dbp} mmHg > 10): take a settling repeat reading."
            )
        else:
            likelihood_notes.append(
                f"Repeat reading is moderately close to prior ({request.prior_sbp}/{request.prior_dbp}, "
                f"Δ{diff_sbp}/{diff_dbp} mmHg)."
            )

    posterior_reliable = _clamp(posterior_reliable, 0.01, 0.99)

    # 5. Decision Risk (cutoff-flip probability using bias-corrected mean)
    true_sbp_mean = sbp - bias_sbp
    true_dbp_mean = dbp - bias_dbp

    flip_risk_140_90 = _cutoff_flip_probability(
        sbp, dbp, true_sbp_mean, true_dbp_mean, sigma_sbp, sigma_dbp, 140, 90
    )
    flip_risk_180_110 = _cutoff_flip_probability(
        sbp, dbp, true_sbp_mean, true_dbp_mean, sigma_sbp, sigma_dbp, 180, 110
    )

    dist_140_90 = min(abs(sbp - 140), abs(dbp - 90))
    dist_180_110 = min(abs(sbp - 180), abs(dbp - 110))
    if sbp >= 170 or dbp >= 105 or dist_180_110 < dist_140_90:
        nearest_cutoff = "180/110"
        decision_risk = flip_risk_180_110
    else:
        nearest_cutoff = "140/90"
        decision_risk = flip_risk_140_90

    is_critical = sbp >= 180 or dbp >= 110
    is_repeat_critical = (
        (request.prior_sbp is not None and request.prior_sbp >= 180)
        or (request.prior_dbp is not None and request.prior_dbp >= 110)
    )
    is_drifted_monitor = (
        monitor.status == "drifted"
        or abs(bias_sbp) > 5
        or abs(bias_dbp) > 5
        or monitor.prior_reliable < 0.50
    )

    # 6. Action Selection — device-first framing
    next_step: NextStep
    urgency: Urgency
    verified_urgent = False

    if hard_vetoes:
        next_step = "Reject"
        urgency = "high" if is_critical else "caution"
        headline = "Reading rejected — device or display error"
        explanation = (
            "The measurement cannot be trusted because of a hardware or image-readability veto: "
            + " ".join(hard_vetoes)
        )
        recommended_action = (
            "Reposition the cuff or clear glare/blur on the display, then take a fresh reading."
        )
    elif request.is_duplicate_photo:
        # Security & clinical safety gate: a reused photo can NEVER confirm Verified Urgent
        # or substitute for a fresh measurement.
        next_step = "Repeat"
        urgency = "high" if is_critical else "caution"
        headline = (
            "Duplicate photo on critical reading — fresh repeat required"
            if is_critical
            else "Duplicate monitor photo detected — retake required"
        )
        explanation = (
            "This image matches a previously submitted display photo. "
            "A reused photo cannot verify a new or repeat blood pressure reading."
        )
        recommended_action = "Clear the previous reading and photograph a fresh measurement."
    elif is_critical and is_repeat_critical:
        next_step = "Accept"
        urgency = "verified_urgent"
        verified_urgent = True
        headline = f"Verified urgent reading ({sbp}/{dbp} mmHg) — refer immediately"
        explanation = (
            f"A critical blood pressure reading was confirmed on repeat "
            f"(prior {request.prior_sbp}/{request.prior_dbp} → current {sbp}/{dbp} mmHg). "
            "Treat this as a verified urgent result regardless of device noise."
        )
        recommended_action = (
            "Initiate immediate referral per clinic protocol and notify the medical officer."
        )
    elif is_critical:
        next_step = "Repeat"
        urgency = "high"
        headline = f"Critical reading ({sbp}/{dbp} mmHg) — repeat immediately"
        explanation = (
            f"This reading crosses the 180/110 mmHg urgent threshold. "
            "Pakka Reading never dismisses a first critical reading, even when monitor noise is present."
        )
        recommended_action = (
            "Keep the patient seated calmly, verify cuff fit, and take an immediate repeat reading "
            "to confirm before referral."
        )
    elif is_drifted_monitor and (decision_risk >= DECISION_RISK_THRESHOLD or abs(sbp - 140) <= 15 or abs(dbp - 90) <= 10):
        next_step = "Switch"
        urgency = "caution"
        headline = f"Switch monitor — {monitor.id} shows calibration drift"
        explanation = (
            f"{monitor.label} has a recorded buddy-check offset of {bias_sbp:+.0f}/{bias_dbp:+.0f} mmHg "
            f"(last check {monitor.last_buddy_check_days_ago} days ago). Because {sbp}/{dbp} mmHg sits near "
            f"the {nearest_cutoff} cutoff, the cutoff-flip risk is {decision_risk * 100:.0f}%."
        )
        alt_monitor_hint = (
            "another trusted, buddy-checked monitor"
            if monitor.id == "MON-01"
            else "a trusted, buddy-checked monitor (such as MON-01)"
        )
        recommended_action = (
            f"Switch to {alt_monitor_hint} and re-measure, "
            "then flag this unit for a side-by-side buddy check."
        )
    elif repeat_disagrees:
        next_step = "Switch" if is_drifted_monitor else "Repeat"
        urgency = "caution"
        headline = f"Readings disagree — {'switch monitor' if is_drifted_monitor else 'repeat reading'}"
        explanation = (
            f"The repeat value ({sbp}/{dbp} mmHg) differs by more than 10 mmHg from the prior "
            f"reading ({request.prior_sbp}/{request.prior_dbp} mmHg). Device or cuff variability "
            "is still too high to classify confidently."
        )
        recommended_action = (
            "Switch to a buddy-checked monitor and retake."
            if is_drifted_monitor
            else "Check cuff positioning and battery, allow 1 minute of quiet rest, and take one more reading."
        )
    elif decision_risk >= DECISION_RISK_THRESHOLD:
        next_step = "Repeat"
        urgency = "caution"
        headline = f"Borderline reading ({sbp}/{dbp} mmHg) — repeat recommended"
        explanation = (
            f"Although the monitor reports {sbp}/{dbp} mmHg, measurement noise widens uncertainty "
            f"(σ = {sigma_sbp:.1f}/{sigma_dbp:.1f} mmHg), giving a {decision_risk * 100:.0f}% chance "
            f"the true value crosses the {nearest_cutoff} clinical cutoff."
        )
        recommended_action = (
            "Check cuff wrap on bare upper arm, confirm back/arm support, and take one repeat reading."
        )
    else:
        next_step = "Accept"
        urgency = "normal"
        if likelihood_notes:
            headline = f"Accept {sbp}/{dbp} mmHg — low decision risk ({decision_risk * 100:.1f}%)"
            explanation = (
                f"Some device or setup noise was detected, but {sbp}/{dbp} mmHg is safely separated "
                f"from the {nearest_cutoff} cutoff (flip risk {decision_risk * 100:.1f}%). "
                "No unnecessary repeat is needed."
            )
            recommended_action = "Record the reading normally and proceed with routine care."
        else:
            headline = f"Accept {sbp}/{dbp} mmHg — verified reliable"
            explanation = (
                f"{monitor.label} is well calibrated and measurement conditions were clean. "
                f"Cutoff-flip risk at {nearest_cutoff} is only {decision_risk * 100:.1f}%."
            )
            recommended_action = "Record the reading normally."

    bayesian_trace = BayesianTrace(
        prior_reliable=round(prior_reliable, 4),
        posterior_reliable=round(posterior_reliable, 4),
        effective_sigma_sbp=round(sigma_sbp, 2),
        effective_sigma_dbp=round(sigma_dbp, 2),
        bias_sbp=round(bias_sbp, 2),
        bias_dbp=round(bias_dbp, 2),
        flip_risk_140_90=round(flip_risk_140_90, 4),
        flip_risk_180_110=round(flip_risk_180_110, 4),
        decision_risk=round(decision_risk, 4),
        nearest_cutoff=nearest_cutoff,
        likelihood_notes=likelihood_notes,
        hard_vetoes=hard_vetoes,
    )

    localized_speech = _build_localized_speech(next_step, sbp, dbp, urgency, monitor.id)
    context_summary = _summarize_context(
        monitor, checklist, flags, request.worker_context, request.is_duplicate_photo
    )

    return VerifyReadingResponse(
        reading_id=rid,
        monitor_id=monitor.id,
        sbp=sbp,
        dbp=dbp,
        pulse=request.pulse,
        next_step=next_step,
        urgency=urgency,
        verified_urgent=verified_urgent,
        headline=headline,
        explanation=explanation,
        recommended_action=recommended_action,
        localized_speech=localized_speech,
        bayesian=bayesian_trace,
        context_summary=context_summary,
        agent_mode="deterministic_fallback",
        timestamp=timestamp,
    )


def _fuzzy_drift_membership(abs_delta: float, tolerance: float = 5.0) -> FuzzyMembership:
    """Modality-scaled trapezoidal/triangular fuzzy membership sets for calibration drift.

    Scales smoothly around ``tolerance`` (e.g., 5 mmHg for BP, 15 mg/dL for GLU,
    0.8 g/dL for HB, 2% for SPO2, 0.5 kg for SCALE):
      - calibrated: 1.0 at <= 0.6*tol, slopes down to 0.0 at 1.4*tol
      - borderline: 0.0 at <= 0.6*tol, peaks 1.0 across [1.2*tol, 1.6*tol], slopes down to 0.0 at 2.4*tol
      - drifted:    0.0 at <= 1.4*tol, slopes up to 1.0 at >= 2.4*tol
    """
    tol = max(1e-6, tolerance)
    d = max(0.0, abs_delta) / tol

    if d <= 0.6:
        cal = 1.0
    elif d >= 1.4:
        cal = 0.0
    else:
        cal = (1.4 - d) / 0.8

    if d <= 0.6 or d >= 2.4:
        border = 0.0
    elif d < 1.2:
        border = (d - 0.6) / 0.6
    elif d <= 1.6:
        border = 1.0
    else:
        border = (2.4 - d) / 0.8

    if d <= 1.4:
        drifted = 0.0
    elif d >= 2.4:
        drifted = 1.0
    else:
        drifted = (d - 1.4) / 1.0

    return FuzzyMembership(
        calibrated=round(_clamp(cal, 0.0, 1.0), 3),
        borderline=round(_clamp(border, 0.0, 1.0), 3),
        drifted=round(_clamp(drifted, 0.0, 1.0), 3),
    )


def _normal_bayesian_update(
    prior_mean: float,
    prior_std: float,
    obs_value: float,
    obs_std: float,
) -> tuple[float, float]:
    """Conjugate Normal-Normal Bayesian posterior update (mean, std)."""
    if not (math.isfinite(prior_mean) and math.isfinite(obs_value)):
        return 0.0, max(1e-3, obs_std)
    safe_prior_std = max(1e-3, prior_std) if math.isfinite(prior_std) else 10.0
    safe_obs_std = max(1e-3, obs_std) if math.isfinite(obs_std) else 10.0
    prior_prec = 1.0 / (safe_prior_std * safe_prior_std)
    obs_prec = 1.0 / (safe_obs_std * safe_obs_std)
    post_prec = prior_prec + obs_prec
    post_var = 1.0 / post_prec
    post_mean = post_var * (prior_prec * prior_mean + obs_prec * obs_value)
    return post_mean, math.sqrt(post_var)


def evaluate_buddy_check(
    field_monitor: MonitorRecord,
    ref_monitor: MonitorRecord,
    field_sbp: float,
    field_dbp: float,
    ref_sbp: float,
    ref_dbp: float,
    check_id: str | None = None,
    tolerance: float = 5.0,
    unit: str = "mmHg",
    has_secondary: bool = True,
) -> BuddyCheckResponse:
    """Evaluate a paired buddy check using modality-scaled Hybrid Bayesian + Fuzzy Logic.

    Properly scales tolerance, physiological variability, and fuzzy membership breakpoints
    across BP (±5 mmHg), GLU (±15 mg/dL), HB (±0.8 g/dL), SPO2 (±2%), and SCALE (±0.5 kg).
    """
    cid = check_id or f"BC-{uuid4().hex[:8].upper()}"
    timestamp = _now_iso()
    tol = max(0.05, float(tolerance))

    delta_sbp = round(float(field_sbp) - float(ref_sbp), 2)
    delta_dbp = round(float(field_dbp) - float(ref_dbp), 2) if has_secondary else 0.0

    # 1. Combined observation uncertainty scaled to modality tolerance
    #    BP: physio 3.5 mmHg (0.7*tol); GLU: ~10.5 mg/dL; HB: ~0.56 g/dL; SCALE: ~0.18 kg
    is_bp = unit == "mmHg"
    sigma_physio_primary = 3.5 if is_bp else (0.35 * tol if unit == "kg" else 0.55 * tol)
    sigma_physio_secondary = 2.5 if is_bp else (0.55 * tol if has_secondary else 1.0)

    field_sig_p = max(0.05 * tol, float(field_monitor.base_sigma_sbp))
    ref_sig_p = max(0.05 * tol, float(ref_monitor.base_sigma_sbp))
    obs_sigma_sbp = math.sqrt(field_sig_p**2 + ref_sig_p**2 + sigma_physio_primary**2)

    if has_secondary:
        field_sig_s = max(0.05 * tol, float(field_monitor.base_sigma_dbp))
        ref_sig_s = max(0.05 * tol, float(ref_monitor.base_sigma_dbp))
        obs_sigma_dbp = math.sqrt(field_sig_s**2 + ref_sig_s**2 + sigma_physio_secondary**2)
    else:
        obs_sigma_dbp = 1.0

    # 2. Prior bias distribution scaled to modality tolerance (wider when overdue)
    age_factor = 1.0 + max(0.0, (field_monitor.last_buddy_check_days_ago - 14) / 30.0)
    prior_sigma_sbp = min(3.2 * tol, 1.35 * tol * age_factor)
    prior_sigma_dbp = min(2.6 * tol, 1.1 * tol * age_factor)

    post_mean_sbp, post_sigma_sbp = _normal_bayesian_update(
        prior_mean=float(field_monitor.last_buddy_delta_sbp),
        prior_std=prior_sigma_sbp,
        obs_value=delta_sbp,
        obs_std=obs_sigma_sbp,
    )
    if has_secondary:
        post_mean_dbp, post_sigma_dbp = _normal_bayesian_update(
            prior_mean=float(field_monitor.last_buddy_delta_dbp),
            prior_std=prior_sigma_dbp,
            obs_value=delta_dbp,
            obs_std=obs_sigma_dbp,
        )
    else:
        post_mean_dbp, post_sigma_dbp = 0.0, 0.0

    # 3. Continuous probability true bias lies inside ±tolerance
    prob_iso_sbp = _clamp(
        _norm_cdf(tol, post_mean_sbp, post_sigma_sbp)
        - _norm_cdf(-tol, post_mean_sbp, post_sigma_sbp),
        0.0,
        1.0,
    )
    if has_secondary:
        prob_iso_dbp = _clamp(
            _norm_cdf(tol, post_mean_dbp, post_sigma_dbp)
            - _norm_cdf(-tol, post_mean_dbp, post_sigma_dbp),
            0.0,
            1.0,
        )
        prob_iso_combined = _clamp(prob_iso_sbp * prob_iso_dbp, 0.0, 1.0)
        eff_bias_mag = max(abs(post_mean_sbp), abs(post_mean_dbp))
    else:
        prob_iso_dbp = 1.0
        prob_iso_combined = prob_iso_sbp
        eff_bias_mag = abs(post_mean_sbp)

    # 4. Modality-scaled fuzzy linguistic membership scores
    fuzzy = _fuzzy_drift_membership(eff_bias_mag, tolerance=tol)

    # 5. Soft decision state separating Calibrated / Inconclusive / Drifted
    old_prior = _clamp(field_monitor.prior_reliable, 0.0, 1.0)
    delta_fmt = (
        f"Δ{delta_sbp:+.2f}/{delta_dbp:+.2f} {unit}" if has_secondary else f"Δ{delta_sbp:+.2f} {unit}"
    )
    post_fmt = (
        f"{post_mean_sbp:+.2f}±{post_sigma_sbp:.2f} / {post_mean_dbp:+.2f}±{post_sigma_dbp:.2f} {unit}"
        if has_secondary
        else f"{post_mean_sbp:+.2f}±{post_sigma_sbp:.2f} {unit}"
    )

    new_status: MonitorStatus
    if prob_iso_combined >= 0.62 and fuzzy.calibrated >= 0.65 and fuzzy.drifted < 0.25:
        decision_state = "calibrated"
        passed = True
        new_status = "trusted"
        new_prior = _clamp(0.30 * old_prior + 0.70 * max(0.84, prob_iso_combined), 0.75, 0.98)
        explanation = (
            f"Bayesian + Fuzzy check against {ref_monitor.id} confirms calibration: "
            f"observed {delta_fmt} updates true bias posterior to {post_fmt} "
            f"(P(±{tol:g} {unit}) = {prob_iso_combined * 100:.0f}%, fuzzy calibrated = {fuzzy.calibrated:.2f})."
        )
    elif prob_iso_combined <= 0.28 or fuzzy.drifted >= 0.65:
        decision_state = "drifted"
        passed = False
        new_status = "drifted"
        target_low = max(0.15, min(0.42, prob_iso_combined))
        new_prior = _clamp(0.30 * old_prior + 0.70 * target_low, 0.15, 0.45)
        explanation = (
            f"Bayesian + Fuzzy check against {ref_monitor.id} detects likely drift: "
            f"observed {delta_fmt} yields posterior bias {post_fmt} "
            f"(P(±{tol:g} {unit}) = {prob_iso_combined * 100:.0f}%, fuzzy drifted = {fuzzy.drifted:.2f}). "
            "Quarantine this device for biomedical check."
        )
    else:
        decision_state = "inconclusive"
        passed = False
        new_status = "watch"
        new_prior = _clamp(0.45 * old_prior + 0.55 * (0.45 + 0.35 * prob_iso_combined), 0.35, 0.74)
        explanation = (
            f"Inconclusive due to measurement uncertainty (σ_comb = ±{obs_sigma_sbp:.2f} {unit}): "
            f"observed {delta_fmt} yields posterior bias {post_fmt} "
            f"(P(±{tol:g} {unit}) = {prob_iso_combined * 100:.0f}%, fuzzy borderline = {fuzzy.borderline:.2f}). "
            "Take a 2nd paired check before marking this device drifted."
        )

    return BuddyCheckResponse(
        check_id=cid,
        field_monitor_id=field_monitor.id,
        reference_monitor_id=ref_monitor.id,
        delta_sbp=delta_sbp,
        delta_dbp=delta_dbp,
        passed=passed,
        old_prior_reliable=round(old_prior, 4),
        new_prior_reliable=round(new_prior, 4),
        new_status=new_status,
        explanation=explanation,
        timestamp=timestamp,
        unit=unit,
        tolerance=tol,
        posterior_bias_sbp=round(post_mean_sbp, 3),
        posterior_bias_dbp=round(post_mean_dbp, 3),
        posterior_sigma_sbp=round(post_sigma_sbp, 3),
        posterior_sigma_dbp=round(post_sigma_dbp, 3),
        combined_uncertainty_sbp=round(obs_sigma_sbp, 3),
        prob_within_iso_sbp=round(prob_iso_sbp, 4),
        prob_within_iso_dbp=round(prob_iso_dbp, 4),
        prob_within_iso_combined=round(prob_iso_combined, 4),
        fuzzy=fuzzy,
        decision_state=decision_state,
    )
