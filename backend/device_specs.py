"""DeviceSpec adapter registry for Pakka Reading v2 multi-device platform."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

V2DeviceType = Literal[
    "bp_monitor",
    "glucometer",
    "hemoglobin_meter",
    "pulse_oximeter",
    "weighing_scale",
]


class ChecklistSpec(BaseModel):
    key: str
    label: str
    sigma_penalty: float = Field(ge=0.0)


class DeviceSpec(BaseModel):
    device_type: V2DeviceType
    short_code: str
    display_name: str
    primary_label: str
    secondary_label: str | None = None
    unit: str
    alt_units: list[str] = Field(default_factory=list)
    phys_min: float
    phys_max: float
    referral_low: float | None = None
    referral_high: float | None = None
    critical_low: float | None = None
    critical_high: float | None = None
    buddy_tolerance: float
    base_sigma: float
    checklist_items: list[ChecklistSpec]
    ocr_prompt_hints: str


DEVICE_SPECS: dict[V2DeviceType, DeviceSpec] = {
    "bp_monitor": DeviceSpec(
        device_type="bp_monitor",
        short_code="BP",
        display_name="BP Monitor",
        primary_label="SBP",
        secondary_label="DBP",
        unit="mmHg",
        alt_units=[],
        phys_min=50,
        phys_max=300,
        referral_high=140,
        critical_high=180,
        buddy_tolerance=5.0,
        base_sigma=3.0,
        checklist_items=[
            ChecklistSpec(key="rested_5_min", label="5-min quiet rest", sigma_penalty=7.5),
            ChecklistSpec(key="supported_back_arm", label="Back & arm supported", sigma_penalty=6.5),
            ChecklistSpec(key="bare_upper_arm", label="Bare upper arm", sigma_penalty=8.5),
        ],
        ocr_prompt_hints="Read SYS (mmHg), DIA (mmHg), PUL (/min), low battery, irregular heartbeat, and E1/E2 errors.",
    ),
    "glucometer": DeviceSpec(
        device_type="glucometer",
        short_code="GLU",
        display_name="Glucometer",
        primary_label="Glucose",
        secondary_label=None,
        unit="mg/dL",
        alt_units=["mmol/L"],
        phys_min=20,
        phys_max=600,
        referral_low=70,
        referral_high=126,
        critical_low=54,
        critical_high=400,
        buddy_tolerance=15.0,
        base_sigma=7.0,
        checklist_items=[
            ChecklistSpec(key="meal_context", label="Fasting / meal context noted", sigma_penalty=14.0),
            ChecklistSpec(key="clean_dry_hands", label="Hands washed & dry", sigma_penalty=10.0),
            ChecklistSpec(key="valid_strip", label="Strip unexpired & matched lot", sigma_penalty=18.0),
        ],
        ocr_prompt_hints="Read numeric blood glucose value, unit (mg/dL or mmol/L), HI/LO, strip icon, and error codes (E-1/E-2/E-3).",
    ),
    "hemoglobin_meter": DeviceSpec(
        device_type="hemoglobin_meter",
        short_code="HB",
        display_name="Haemoglobinometer",
        primary_label="Hb",
        secondary_label=None,
        unit="g/dL",
        alt_units=[],
        phys_min=2.0,
        phys_max=25.0,
        referral_low=11.0,
        referral_high=17.5,
        critical_low=7.0,
        critical_high=20.0,
        buddy_tolerance=0.8,
        base_sigma=0.45,
        checklist_items=[
            ChecklistSpec(key="capillary_drop", label="Fresh capillary drop (no squeeze)", sigma_penalty=0.75),
            ChecklistSpec(key="timing_ok", label="Read within strip/cuvette window", sigma_penalty=0.6),
            ChecklistSpec(key="clean_cuvette", label="Optical window clean & bubble-free", sigma_penalty=0.85),
        ],
        ocr_prompt_hints="Read hemoglobin concentration in g/dL, check for bubble/optical warnings, low battery, and Err codes.",
    ),
    "pulse_oximeter": DeviceSpec(
        device_type="pulse_oximeter",
        short_code="SPO2",
        display_name="Pulse Oximeter",
        primary_label="SpO₂",
        secondary_label="Pulse",
        unit="%",
        alt_units=[],
        phys_min=50,
        phys_max=100,
        referral_low=94,
        critical_low=90,
        buddy_tolerance=2.0,
        base_sigma=1.4,
        checklist_items=[
            ChecklistSpec(key="warm_fingers", label="Warm finger & perfusion ok", sigma_penalty=2.2),
            ChecklistSpec(key="hand_still", label="Hand resting still", sigma_penalty=2.5),
            ChecklistSpec(key="bare_nail", label="No dark polish / bare nail", sigma_penalty=1.8),
        ],
        ocr_prompt_hints="Read %SpO2 saturation and PR bpm, waveform regularity, low perfusion indicator, and battery icon.",
    ),
    "weighing_scale": DeviceSpec(
        device_type="weighing_scale",
        short_code="SCALE",
        display_name="Weighing Scale",
        primary_label="Weight",
        secondary_label=None,
        unit="kg",
        alt_units=["lb"],
        phys_min=1.0,
        phys_max=250.0,
        buddy_tolerance=0.5,
        base_sigma=0.25,
        checklist_items=[
            ChecklistSpec(key="zero_tare", label="Zero / tare confirmed (0.0)", sigma_penalty=0.8),
            ChecklistSpec(key="flat_floor", label="Flat, hard surface", sigma_penalty=0.6),
            ChecklistSpec(key="standing_still", label="Patient standing still, barefoot", sigma_penalty=0.5),
        ],
        ocr_prompt_hints="Read weight value and unit (kg or lb), unstable indicator, and low battery / Err code.",
    ),
}


def get_all_device_specs() -> list[DeviceSpec]:
    return list(DEVICE_SPECS.values())


def get_device_spec(device_type: str) -> DeviceSpec:
    spec = DEVICE_SPECS.get(device_type)  # type: ignore[arg-type]
    if spec is None:
        raise KeyError(f"Unsupported device_type: {device_type}")
    return spec


def normalize_primary_value(device_type: str, value: float, unit: str | None) -> tuple[float, str]:
    """Normalize alternate units into the spec's canonical unit."""
    spec = get_device_spec(device_type)
    u = (unit or spec.unit).strip().lower()
    if device_type == "glucometer" and u in {"mmol/l", "mmol"}:
        return round(value * 18.0182, 1), "mg/dL"
    if device_type == "weighing_scale" and u in {"lb", "lbs"}:
        return round(value * 0.453592, 1), "kg"
    return value, spec.unit
