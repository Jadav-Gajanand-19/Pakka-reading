"""Pydantic v2 domain models for Pakka Reading."""

from __future__ import annotations

from typing import Any, Literal, Optional

from pydantic import BaseModel, Field

DeviceType = Literal[
    "bp_monitor",
    "glucometer",
    "hemoglobin_meter",
    "pulse_oximeter",
    "weighing_scale",
]
NextStep = Literal["Accept", "Repeat", "Switch", "Reject"]
Language = Literal["en", "hi", "te"]
MonitorStatus = Literal["trusted", "watch", "drifted", "overdue"]
Urgency = Literal["normal", "caution", "high", "verified_urgent"]
VisionSource = Literal["live_gemini", "simulated_demo", "manual"]
AgentMode = Literal["live_gemini", "deterministic_fallback"]


class MonitorRecord(BaseModel):
    """Registered clinical measurement device with Bayesian reliability state."""

    id: str
    label: str
    device_type: DeviceType
    sub_centre: str
    status: MonitorStatus
    prior_reliable: float = Field(ge=0.0, le=1.0)
    base_sigma_sbp: float = Field(default=3.0, ge=0.0)
    base_sigma_dbp: float = Field(default=2.0, ge=0.0)
    last_buddy_delta_sbp: float = 0.0
    last_buddy_delta_dbp: float = 0.0
    last_buddy_check_days_ago: int = Field(default=0, ge=0)
    total_readings: int = Field(default=0, ge=0)
    drift_events: int = Field(default=0, ge=0)
    is_reference: bool = False
    notes: str = ""


class ChecklistState(BaseModel):
    """Three-item guided BP measurement preparation checklist."""

    rested_5_min: bool = True
    supported_back_arm: bool = True
    bare_upper_arm: bool = True


class DeviceFlags(BaseModel):
    """Hardware and image-quality flags detected on the device screen."""

    low_battery: bool = False
    irregular_heartbeat: bool = False
    cuff_error: Optional[str] = None
    glare_score: float = Field(default=0.0, ge=0.0, le=1.0)
    blur_score: float = Field(default=0.0, ge=0.0, le=1.0)
    motion_error: bool = False


class VisionExtraction(BaseModel):
    """Structured reading extracted from a monitor display photo."""

    sbp: Optional[int] = None
    dbp: Optional[int] = None
    pulse: Optional[int] = None
    unit: str = "mmHg"
    confidence: float = Field(default=1.0, ge=0.0, le=1.0)
    readable: bool = True
    flags: DeviceFlags = Field(default_factory=DeviceFlags)
    image_hash: str = ""
    is_duplicate_photo: bool = False
    duplicate_of_reading_id: Optional[str] = None
    source: VisionSource = "manual"
    raw_notes: str = ""


class VerifyReadingRequest(BaseModel):
    """Input payload for Bayesian reading verification."""

    monitor_id: str
    sbp: Optional[int] = None
    dbp: Optional[int] = None
    pulse: Optional[int] = None
    checklist: ChecklistState = Field(default_factory=ChecklistState)
    flags: DeviceFlags = Field(default_factory=DeviceFlags)
    worker_context: str = ""
    image_hash: str = ""
    is_duplicate_photo: bool = False
    repeat_of_reading_id: Optional[str] = None
    prior_sbp: Optional[int] = None
    prior_dbp: Optional[int] = None
    language: Language = "en"


class BayesianTrace(BaseModel):
    """Auditable Bayesian calculation trace for a verified reading."""

    prior_reliable: float = Field(ge=0.0, le=1.0)
    posterior_reliable: float = Field(ge=0.0, le=1.0)
    effective_sigma_sbp: float = Field(ge=0.0)
    effective_sigma_dbp: float = Field(ge=0.0)
    bias_sbp: float = 0.0
    bias_dbp: float = 0.0
    flip_risk_140_90: float = Field(ge=0.0, le=1.0)
    flip_risk_180_110: float = Field(ge=0.0, le=1.0)
    decision_risk: float = Field(ge=0.0, le=1.0)
    nearest_cutoff: str
    likelihood_notes: list[str] = Field(default_factory=list)
    hard_vetoes: list[str] = Field(default_factory=list)


class VerifyReadingResponse(BaseModel):
    """Decision response returned to the health worker."""

    reading_id: str
    monitor_id: str
    sbp: Optional[int] = None
    dbp: Optional[int] = None
    pulse: Optional[int] = None
    next_step: NextStep
    urgency: Urgency
    verified_urgent: bool
    headline: str
    explanation: str
    recommended_action: str
    localized_speech: dict[str, str]
    bayesian: BayesianTrace
    context_summary: str
    agent_mode: AgentMode = "deterministic_fallback"
    timestamp: str


class BuddyCheckRequest(BaseModel):
    """Paired side-by-side check comparing a field device against a reference."""

    field_monitor_id: str
    reference_monitor_id: str
    field_sbp: Optional[float] = None
    field_dbp: Optional[float] = None
    reference_sbp: Optional[float] = None
    reference_dbp: Optional[float] = None
    field_monitor_label: Optional[str] = None
    reference_monitor_label: Optional[str] = None
    field_image_hash: str = ""
    reference_image_hash: str = ""


class FuzzyMembership(BaseModel):
    """Smooth linguistic membership scores for drift vagueness (0.0 to 1.0)."""

    calibrated: float = Field(default=0.0, ge=0.0, le=1.0)
    borderline: float = Field(default=0.0, ge=0.0, le=1.0)
    drifted: float = Field(default=0.0, ge=0.0, le=1.0)


class BuddyCheckResponse(BaseModel):
    """Result of an uncertainty-aware Bayesian + Fuzzy buddy check."""

    check_id: str
    field_monitor_id: str
    reference_monitor_id: str
    delta_sbp: float
    delta_dbp: float
    passed: bool
    old_prior_reliable: float = Field(ge=0.0, le=1.0)
    new_prior_reliable: float = Field(ge=0.0, le=1.0)
    new_status: MonitorStatus
    explanation: str
    timestamp: str
    unit: str = "mmHg"
    tolerance: float = 5.0
    # Bayesian + Fuzzy uncertainty-aware diagnostics
    posterior_bias_sbp: float = 0.0
    posterior_bias_dbp: float = 0.0
    posterior_sigma_sbp: float = 0.0
    posterior_sigma_dbp: float = 0.0
    combined_uncertainty_sbp: float = 0.0
    prob_within_iso_sbp: float = Field(default=0.0, ge=0.0, le=1.0)
    prob_within_iso_dbp: float = Field(default=0.0, ge=0.0, le=1.0)
    prob_within_iso_combined: float = Field(default=0.0, ge=0.0, le=1.0)
    fuzzy: FuzzyMembership = Field(default_factory=FuzzyMembership)
    decision_state: Literal["calibrated", "inconclusive", "drifted"] = "inconclusive"


class ReadingRecord(BaseModel):
    """Persisted summary of a verified reading."""

    reading_id: str
    monitor_id: str
    sub_centre: str = ""
    sbp: Optional[int] = None
    dbp: Optional[int] = None
    pulse: Optional[int] = None
    next_step: NextStep
    urgency: Urgency
    verified_urgent: bool
    decision_risk: float = Field(ge=0.0, le=1.0)
    posterior_reliable: float = Field(ge=0.0, le=1.0)
    nearest_cutoff: str
    headline: str
    explanation: str
    recommended_action: str
    worker_context: str = ""
    image_hash: str = ""
    is_duplicate_photo: bool = False
    repeat_of_reading_id: Optional[str] = None
    flags: DeviceFlags = Field(default_factory=DeviceFlags)
    checklist: ChecklistState = Field(default_factory=ChecklistState)
    agent_mode: AgentMode = "deterministic_fallback"
    timestamp: str


class SampleScenario(BaseModel):
    """Pre-built demo scenario for one-click walkthroughs."""

    id: str
    title: str
    subtitle: str
    tag: str
    default_monitor_id: str
    sbp: Optional[int] = None
    dbp: Optional[int] = None
    pulse: Optional[int] = None
    flags: DeviceFlags = Field(default_factory=DeviceFlags)
    checklist: ChecklistState = Field(default_factory=ChecklistState)
    svg_data_url: str
    worker_context: str = ""


class DashboardSummary(BaseModel):
    """Aggregated supervisor dashboard metrics and fleet status."""

    kpis: dict[str, Any]
    sub_centre_summary: list[dict[str, Any]]
    monitors_needing_check: list[MonitorRecord]
    fleet_devices: list[MonitorRecord]
