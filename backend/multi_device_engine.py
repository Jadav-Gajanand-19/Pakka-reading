"""Shared multi-device Bayesian verification engine for Pakka Reading v2."""

from __future__ import annotations

import math
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from pydantic import BaseModel, Field

from .bayesian_engine import _clamp, _norm_cdf
from .device_specs import V2DeviceType, get_device_spec, normalize_primary_value
from .models import DeviceFlags, MonitorRecord, NextStep, Urgency


class MultiDeviceVerifyRequest(BaseModel):
    device_type: V2DeviceType
    monitor_id: str
    primary_value: float
    secondary_value: float | None = None
    unit: str | None = None
    checklist_states: dict[str, bool] = Field(default_factory=dict)
    flags: DeviceFlags = Field(default_factory=DeviceFlags)
    worker_context: str = ""
    image_hash: str = ""
    is_duplicate_photo: bool = False
    prior_value: float | None = None
    language: str = "en"


class MultiDeviceVerifyResponse(BaseModel):
    reading_id: str
    device_type: V2DeviceType
    monitor_id: str
    primary_value: float
    secondary_value: float | None = None
    unit: str
    next_step: NextStep
    urgency: Urgency
    verified_urgent: bool
    headline: str
    explanation: str
    recommended_action: str
    localized_speech: dict[str, str]
    prior_reliable: float
    posterior_reliable: float
    effective_sigma: float
    decision_risk: float
    nearest_cutoff: str
    likelihood_notes: list[str]
    hard_vetoes: list[str]
    timestamp: str


def _cutoff_flip_1d(obs: float, mean: float, sigma: float, cutoff: float) -> float:
    obs_above = obs >= cutoff
    p_below = _norm_cdf(cutoff, mean, sigma)
    return _clamp(p_below if obs_above else (1.0 - p_below), 0.0, 1.0)


def verify_multi_device(
    req: MultiDeviceVerifyRequest,
    monitor: MonitorRecord,
) -> MultiDeviceVerifyResponse:
    spec = get_device_spec(req.device_type)
    rid = f"RD-{uuid4().hex[:8].upper()}"
    ts = datetime.now(timezone.utc).isoformat()

    value, unit = normalize_primary_value(req.device_type, req.primary_value, req.unit)
    likelihood_notes: list[str] = []
    if req.unit and req.unit.strip().lower() != unit.lower():
        likelihood_notes.append(f"Normalized {req.primary_value} {req.unit} → {value} {unit}.")

    hard_vetoes: list[str] = []
    if req.flags.glare_score >= 0.85:
        hard_vetoes.append("Screen glare is too high (≥ 0.85) for reliable reading.")
    if req.flags.blur_score >= 0.85:
        hard_vetoes.append("Screen blur is too high (≥ 0.85) for reliable reading.")
    if req.flags.cuff_error:
        hard_vetoes.append(f"Device reported error code {req.flags.cuff_error.upper()}.")
    if value < spec.phys_min or value > spec.phys_max:
        hard_vetoes.append(
            f"{spec.primary_label} {value} {unit} is outside valid bounds ({spec.phys_min}–{spec.phys_max} {unit})."
        )

    # Prior & calibration-age decay
    prior_reliable = _clamp(monitor.prior_reliable, 0.05, 0.99)
    posterior_reliable = prior_reliable
    sigma = spec.base_sigma
    if monitor.last_buddy_check_days_ago > 30:
        overdue = monitor.last_buddy_check_days_ago - 30
        posterior_reliable *= max(0.55, 1.0 - 0.008 * overdue)
        sigma *= 1.0 + min(0.8, overdue * 0.015)
        likelihood_notes.append(
            f"Device check overdue ({monitor.last_buddy_check_days_ago}d ago); uncertainty widened."
        )

    # 3-tap checklist likelihood updates
    for item in spec.checklist_items:
        ok = req.checklist_states.get(item.key, True)
        if not ok:
            sigma += item.sigma_penalty
            posterior_reliable *= 0.86
            likelihood_notes.append(f"Unchecked '{item.label}' widens uncertainty (+{item.sigma_penalty} {unit}).")

    # Hardware / capture flags
    if req.flags.low_battery:
        sigma += spec.base_sigma * 0.65
        posterior_reliable *= 0.75
        likelihood_notes.append("Low-battery indicator detected — lowers sensor stability.")
    if req.flags.motion_error:
        sigma += spec.base_sigma * 0.85
        posterior_reliable *= 0.78
        likelihood_notes.append("Motion artifact detected during capture.")
    if 0.35 < req.flags.glare_score < 0.85:
        posterior_reliable *= 0.84
        likelihood_notes.append(f"Moderate screen glare ({req.flags.glare_score:.2f}).")

    if req.is_duplicate_photo:
        posterior_reliable *= 0.25
        likelihood_notes.append("Duplicate photo hash detected — cannot count as a fresh measurement.")

    # Repeat agreement tightening
    if req.prior_value is not None:
        diff = abs(value - req.prior_value)
        if diff <= spec.buddy_tolerance:
            sigma *= 0.55
            posterior_reliable = min(0.99, posterior_reliable + 0.12)
            likelihood_notes.append(
                f"Repeat agrees closely with prior ({req.prior_value} {unit}, Δ{diff:.1f} ≤ {spec.buddy_tolerance})."
            )
        elif diff > spec.buddy_tolerance * 2:
            sigma *= 1.35
            posterior_reliable *= 0.72
            likelihood_notes.append(
                f"Repeat diverges from prior ({req.prior_value} {unit}, Δ{diff:.1f} {unit})."
            )

    posterior_reliable = _clamp(posterior_reliable, 0.01, 0.99)

    # Check critical and referral thresholds
    is_critical = (
        (spec.critical_low is not None and value <= spec.critical_low)
        or (spec.critical_high is not None and value >= spec.critical_high)
    )
    is_repeat_critical = req.prior_value is not None and (
        (spec.critical_low is not None and req.prior_value <= spec.critical_low)
        or (spec.critical_high is not None and req.prior_value >= spec.critical_high)
    )

    # Nearest cutoff flip risk
    cutoffs = [
        c
        for c in (spec.critical_low, spec.referral_low, spec.referral_high, spec.critical_high)
        if c is not None
    ]
    if cutoffs:
        nearest = min(cutoffs, key=lambda c: abs(value - c))
        decision_risk = _cutoff_flip_1d(value, value, sigma, nearest)
        nearest_label = f"{nearest:g} {unit}"
    else:
        decision_risk = 0.0
        nearest_label = "N/A"

    is_drifted = monitor.status == "drifted" or monitor.prior_reliable < 0.50

    verified_urgent = False
    if hard_vetoes:
        next_step: NextStep = "Reject"
        urgency: Urgency = "high" if is_critical else "caution"
        headline = f"{spec.display_name} reading rejected — device/capture error"
        explanation = " ".join(hard_vetoes)
        recommended_action = f"Resolve the device or glare issue and retake on {monitor.id}."
    elif req.is_duplicate_photo:
        next_step = "Repeat"
        urgency = "high" if is_critical else "caution"
        headline = "Duplicate photo detected — fresh capture required"
        explanation = "This image matches a previously submitted reading and cannot confirm a new result."
        recommended_action = "Clear the screen and capture a fresh measurement."
    elif is_critical and is_repeat_critical:
        next_step = "Accept"
        urgency = "verified_urgent"
        verified_urgent = True
        headline = f"Verified urgent {spec.primary_label}: {value:g} {unit}"
        explanation = (
            f"Critical {spec.display_name.lower()} value confirmed on repeat "
            f"(prior {req.prior_value:g} → {value:g} {unit}). Escalate immediately per clinic protocol."
        )
        recommended_action = "Refer patient immediately to PHC / Medical Officer."
    elif is_critical:
        next_step = "Repeat"
        urgency = "high"
        headline = f"Critical {spec.primary_label} ({value:g} {unit}) — repeat immediately"
        explanation = (
            f"This value crosses the critical threshold ({nearest_label}). "
            "Never dismiss a critical screening result without a verification retake."
        )
        recommended_action = "Keep the patient calm and perform an immediate repeat check."
    elif is_drifted and decision_risk >= 0.10:
        next_step = "Switch"
        urgency = "caution"
        headline = f"Switch {spec.display_name.lower()} — {monitor.id} needs check"
        explanation = (
            f"{monitor.label} has low reliability ({prior_reliable * 100:.0f}%) and flip risk at "
            f"{nearest_label} is {decision_risk * 100:.0f}%."
        )
        recommended_action = "Switch to a trusted, recently checked device and re-measure."
    elif decision_risk >= 0.15:
        next_step = "Repeat"
        urgency = "caution"
        headline = f"Borderline {spec.primary_label} ({value:g} {unit}) — repeat recommended"
        explanation = (
            f"Uncertainty (±{sigma:.1f} {unit}) creates a {decision_risk * 100:.0f}% chance "
            f"of flipping across {nearest_label}."
        )
        recommended_action = "Confirm the 3-tap checklist and take one repeat reading."
    else:
        next_step = "Accept"
        urgency = "normal"
        headline = f"Accept {value:g} {unit} — verified reliable"
        explanation = (
            f"{monitor.label} is stable with low cutoff-flip risk ({decision_risk * 100:.1f}%) "
            f"relative to {nearest_label}."
        )
        recommended_action = "Record the reading normally."

    speech = {
        "en": f"{next_step}. {spec.primary_label} {value:g} {unit}. {recommended_action}",
        "hi": f"{next_step}: {spec.primary_label} {value:g} {unit}।",
        "te": f"{next_step}: {spec.primary_label} {value:g} {unit}.",
    }

    return MultiDeviceVerifyResponse(
        reading_id=rid,
        device_type=req.device_type,
        monitor_id=monitor.id,
        primary_value=value,
        secondary_value=req.secondary_value,
        unit=unit,
        next_step=next_step,
        urgency=urgency,
        verified_urgent=verified_urgent,
        headline=headline,
        explanation=explanation,
        recommended_action=recommended_action,
        localized_speech=speech,
        prior_reliable=round(prior_reliable, 4),
        posterior_reliable=round(posterior_reliable, 4),
        effective_sigma=round(sigma, 2),
        decision_risk=round(decision_risk, 4),
        nearest_cutoff=nearest_label,
        likelihood_notes=likelihood_notes,
        hard_vetoes=hard_vetoes,
        timestamp=ts,
    )


def get_multi_device_samples() -> dict[str, list[dict[str, Any]]]:
    """4-scenario synthetic fixture sets per v2 modality."""
    return {
        "glucometer": [
            {"id": "glu_clean", "title": "Normal Fasting", "tag": "Accept", "monitor_id": "GLU-01", "primary_value": 94, "unit": "mg/dL", "checklist_states": {"meal_context": True, "clean_dry_hands": True, "valid_strip": True}, "flags": {}},
            {"id": "glu_mmol", "title": "Auto mmol/L", "tag": "Repeat", "monitor_id": "GLU-01", "primary_value": 7.1, "unit": "mmol/L", "checklist_states": {"meal_context": False, "clean_dry_hands": True, "valid_strip": True}, "flags": {}},
            {"id": "glu_drift", "title": "Borderline · GLU-04", "tag": "Switch", "monitor_id": "GLU-04", "primary_value": 129, "unit": "mg/dL", "checklist_states": {"meal_context": True, "clean_dry_hands": True, "valid_strip": True}, "flags": {}},
            {"id": "glu_urgent", "title": "Critical Low", "tag": "Urgent", "monitor_id": "GLU-01", "primary_value": 46, "unit": "mg/dL", "checklist_states": {"meal_context": True, "clean_dry_hands": True, "valid_strip": True}, "flags": {}},
        ],
        "hemoglobin_meter": [
            {"id": "hb_clean", "title": "Normal Hb", "tag": "Accept", "monitor_id": "HB-02", "primary_value": 13.4, "unit": "g/dL", "checklist_states": {"capillary_drop": True, "timing_ok": True, "clean_cuvette": True}, "flags": {}},
            {"id": "hb_border", "title": "Borderline Anemia", "tag": "Repeat", "monitor_id": "HB-02", "primary_value": 11.1, "unit": "g/dL", "checklist_states": {"capillary_drop": False, "timing_ok": True, "clean_cuvette": True}, "flags": {}},
            {"id": "hb_err", "title": "Cuvette Error", "tag": "Reject", "monitor_id": "HB-02", "primary_value": 10.2, "unit": "g/dL", "checklist_states": {"capillary_drop": True, "timing_ok": True, "clean_cuvette": False}, "flags": {"cuff_error": "E3"}},
            {"id": "hb_urgent", "title": "Severe Anemia", "tag": "Urgent", "monitor_id": "HB-02", "primary_value": 6.4, "unit": "g/dL", "checklist_states": {"capillary_drop": True, "timing_ok": True, "clean_cuvette": True}, "flags": {}},
        ],
        "pulse_oximeter": [
            {"id": "ox_clean", "title": "Normal SpO₂", "tag": "Accept", "monitor_id": "OX-01", "primary_value": 98, "secondary_value": 74, "unit": "%", "checklist_states": {"warm_fingers": True, "hand_still": True, "bare_nail": True}, "flags": {}},
            {"id": "ox_cold", "title": "Cold Finger Motion", "tag": "Repeat", "monitor_id": "OX-01", "primary_value": 93, "secondary_value": 88, "unit": "%", "checklist_states": {"warm_fingers": False, "hand_still": False, "bare_nail": True}, "flags": {"motion_error": True}},
            {"id": "ox_drift", "title": "Borderline · OX-03", "tag": "Switch", "monitor_id": "OX-03", "primary_value": 94, "secondary_value": 84, "unit": "%", "checklist_states": {"warm_fingers": True, "hand_still": True, "bare_nail": True}, "flags": {}},
            {"id": "ox_urgent", "title": "Critical Hypoxia", "tag": "Urgent", "monitor_id": "OX-01", "primary_value": 86, "secondary_value": 112, "unit": "%", "checklist_states": {"warm_fingers": True, "hand_still": True, "bare_nail": True}, "flags": {}},
        ],
        "weighing_scale": [
            {"id": "sc_clean", "title": "Stable Weight", "tag": "Accept", "monitor_id": "SCL-01", "primary_value": 64.2, "unit": "kg", "checklist_states": {"zero_tare": True, "flat_floor": True, "standing_still": True}, "flags": {}},
            {"id": "sc_lb", "title": "Auto lb → kg", "tag": "Accept", "monitor_id": "SCL-01", "primary_value": 141.5, "unit": "lb", "checklist_states": {"zero_tare": True, "flat_floor": True, "standing_still": True}, "flags": {}},
            {"id": "sc_err", "title": "Overload Error", "tag": "Reject", "monitor_id": "SCL-01", "primary_value": 280, "unit": "kg", "checklist_states": {"zero_tare": True, "flat_floor": True, "standing_still": True}, "flags": {}},
            {"id": "sc_motion", "title": "Unstable Floor", "tag": "Accept", "monitor_id": "SCL-01", "primary_value": 58.6, "unit": "kg", "checklist_states": {"zero_tare": True, "flat_floor": False, "standing_still": False}, "flags": {"motion_error": True}},
        ],
    }
