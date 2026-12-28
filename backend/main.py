"""FastAPI server for Pakka Reading."""

from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from .agents import (
    enhance_explanation_with_adk,
    extract_vision_from_image,
    is_gemini_configured,
)
from .bayesian_engine import evaluate_buddy_check, verify_reading as evaluate_reading
from .device_specs import DeviceSpec, get_all_device_specs
from .multi_device_engine import (
    MultiDeviceVerifyRequest,
    MultiDeviceVerifyResponse,
    get_multi_device_samples,
    verify_multi_device,
)
from .models import (
    BuddyCheckRequest,
    BuddyCheckResponse,
    DashboardSummary,
    MonitorRecord,
    ReadingRecord,
    VerifyReadingRequest,
    VerifyReadingResponse,
)
from .samples import get_buddy_check_sample_pair, get_sample_scenarios
from .store import PakkaStore

load_dotenv()

store: PakkaStore | None = None


def _get_store() -> PakkaStore:
    global store
    if store is None:
        store = PakkaStore()
    return store


@asynccontextmanager
async def lifespan(app: FastAPI):
    _get_store()
    yield


app = FastAPI(
    title="Pakka Reading API",
    version="1.0.0",
    description="Device-first BP reading verification engine with Bayesian drift tracking & Gemini Vision.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class TTSRequest(BaseModel):
    text: str
    language: str = "en-IN"


@app.get("/api/health")
def health() -> dict[str, Any]:
    s = _get_store()
    backend_name = getattr(s, "backend_name", None) or getattr(s, "store_backend", "sqlite")
    return {
        "status": "ok",
        "gemini_configured": is_gemini_configured(),
        "store_backend": backend_name,
        "version": "1.0.0",
    }


@app.get("/api/monitors", response_model=list[MonitorRecord])
def list_monitors() -> list[MonitorRecord]:
    return _get_store().list_monitors()


@app.get("/api/monitors/{monitor_id}", response_model=MonitorRecord)
def get_monitor(monitor_id: str) -> MonitorRecord:
    monitor = _get_store().get_monitor(monitor_id)
    if monitor is None:
        raise HTTPException(status_code=404, detail=f"Monitor '{monitor_id}' not found.")
    return monitor


@app.get("/api/samples")
def list_samples() -> dict[str, Any]:
    return {
        "scenarios": get_sample_scenarios(),
        "buddy_check_pair": get_buddy_check_sample_pair(),
    }


MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB upload cap


@app.post("/api/vision/extract")
async def vision_extract(
    file: UploadFile | None = File(default=None),
    sample_id: str | None = Form(default=None),
) -> dict[str, Any]:
    image_bytes: bytes | None = None
    mime_type = "image/jpeg"

    if file is not None:
        mime_type = file.content_type or "image/jpeg"
        if not mime_type.startswith("image/"):
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported file type '{mime_type}'. Please upload an image.",
            )
        image_bytes = await file.read()
        if len(image_bytes) > MAX_IMAGE_BYTES:
            raise HTTPException(
                status_code=413,
                detail="Image exceeds the 10 MB upload limit.",
            )

    extraction = extract_vision_from_image(
        image_bytes=image_bytes,
        mime_type=mime_type,
        sample_id=sample_id,
    )

    s = _get_store()
    image_hash = getattr(extraction, "image_hash", "") or ""
    if image_hash:
        dup_id = s.find_image_hash(image_hash)
        if dup_id:
            extraction.is_duplicate_photo = True
            extraction.duplicate_of_reading_id = dup_id

    return extraction.model_dump()


@app.post("/api/readings/verify", response_model=VerifyReadingResponse)
def verify_reading(req: VerifyReadingRequest) -> VerifyReadingResponse:
    s = _get_store()
    monitor = s.get_monitor(req.monitor_id)
    if monitor is None:
        raise HTTPException(status_code=404, detail=f"Monitor '{req.monitor_id}' not found.")

    # Verify prior reading against stored record when repeat_of_reading_id is supplied
    if req.repeat_of_reading_id:
        prior_record = s.get_reading(req.repeat_of_reading_id)
        if prior_record is not None:
            req = req.model_copy(
                update={
                    "prior_sbp": prior_record.sbp,
                    "prior_dbp": prior_record.dbp,
                }
            )

    # Indexed O(1) duplicate image hash check (never truncated to last 200 readings)
    if req.image_hash and not req.is_duplicate_photo:
        if s.find_image_hash(req.image_hash) is not None:
            req = req.model_copy(update={"is_duplicate_photo": True})

    response = evaluate_reading(req, monitor)
    response = enhance_explanation_with_adk(req, response)

    record = ReadingRecord(
        reading_id=response.reading_id,
        monitor_id=response.monitor_id,
        sub_centre=monitor.sub_centre,
        sbp=response.sbp,
        dbp=response.dbp,
        pulse=response.pulse,
        next_step=response.next_step,
        urgency=response.urgency,
        verified_urgent=response.verified_urgent,
        decision_risk=response.bayesian.decision_risk,
        posterior_reliable=response.bayesian.posterior_reliable,
        nearest_cutoff=response.bayesian.nearest_cutoff,
        headline=response.headline,
        explanation=response.explanation,
        recommended_action=response.recommended_action,
        worker_context=req.worker_context,
        image_hash=req.image_hash,
        is_duplicate_photo=req.is_duplicate_photo,
        repeat_of_reading_id=req.repeat_of_reading_id,
        flags=req.flags,
        checklist=req.checklist,
        agent_mode=response.agent_mode,
        timestamp=response.timestamp,
    )
    s.save_reading(record)
    # Do not permanently poison the duplicate hash table with rejected error screens (e.g. E2)
    if req.image_hash and response.next_step != "Reject":
        s.check_and_record_hash(req.image_hash, response.reading_id)

    return response


@app.get("/api/readings")
def list_readings(limit: int = 50) -> list[Any]:
    return _get_store().list_readings(limit=limit)


@app.post("/api/buddy-check", response_model=BuddyCheckResponse)
def buddy_check(req: BuddyCheckRequest) -> BuddyCheckResponse:
    if req.field_monitor_id == req.reference_monitor_id:
        raise HTTPException(
            status_code=400,
            detail="Field monitor and reference monitor must be different devices.",
        )

    s = _get_store()
    field_monitor = s.get_monitor(req.field_monitor_id)
    if field_monitor is None:
        raise HTTPException(
            status_code=404,
            detail=f"Field monitor '{req.field_monitor_id}' not found.",
        )

    ref_monitor = s.get_monitor(req.reference_monitor_id)
    if ref_monitor is None:
        raise HTTPException(
            status_code=404,
            detail=f"Reference monitor '{req.reference_monitor_id}' not found.",
        )

    if field_monitor.device_type != ref_monitor.device_type:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Cannot compare {field_monitor.device_type} with {ref_monitor.device_type}. "
                "Select two devices of the same modality."
            ),
        )

    if ref_monitor.status == "drifted":
        raise HTTPException(
            status_code=400,
            detail=f"Reference device '{ref_monitor.id}' is marked drifted and cannot serve as a reference.",
        )

    from .device_specs import get_device_spec
    spec = get_device_spec(field_monitor.device_type)
    has_secondary = spec.device_type in {"bp_monitor", "pulse_oximeter"}

    # BP Monitor keeps strict SBP/DBP validation
    if field_monitor.device_type == "bp_monitor":
        for label, sbp_v, dbp_v in (
            ("field", req.field_sbp, req.field_dbp),
            ("reference", req.reference_sbp, req.reference_dbp),
        ):
            if (
                sbp_v is None
                or dbp_v is None
                or not (50 <= sbp_v <= 300)
                or not (30 <= dbp_v <= 200)
                or dbp_v >= sbp_v
            ):
                raise HTTPException(
                    status_code=400,
                    detail=f"Invalid {label} BP values ({sbp_v}/{dbp_v} mmHg). Must satisfy 50≤SBP≤300, 30≤DBP≤200, DBP<SBP.",
                )
    else:
        if req.field_sbp is None or req.reference_sbp is None:
            raise HTTPException(
                status_code=400,
                detail=f"Primary {spec.primary_label} values are required for both devices.",
            )
        for label, val in (("field", req.field_sbp), ("reference", req.reference_sbp)):
            if not (spec.phys_min <= val <= spec.phys_max):
                raise HTTPException(
                    status_code=400,
                    detail=f"Invalid {label} {spec.primary_label} ({val} {spec.unit}). Must be between {spec.phys_min} and {spec.phys_max}.",
                )

    # Persist optional updated device names
    if req.field_monitor_label and req.field_monitor_label.strip():
        field_monitor = field_monitor.model_copy(
            update={"label": req.field_monitor_label.strip()[:80]}
        )
        s.update_monitor(field_monitor)
    if req.reference_monitor_label and req.reference_monitor_label.strip():
        ref_monitor = ref_monitor.model_copy(
            update={"label": req.reference_monitor_label.strip()[:80]}
        )
        s.update_monitor(ref_monitor)

    f_dbp = float(req.field_dbp) if (has_secondary and req.field_dbp is not None) else 0.0
    r_dbp = float(req.reference_dbp) if (has_secondary and req.reference_dbp is not None) else 0.0
    delta_sbp = round(float(req.field_sbp) - float(req.reference_sbp), 2)
    delta_dbp = round(f_dbp - r_dbp, 2) if has_secondary else 0.0

    if (
        field_monitor.last_buddy_check_days_ago == 0
        and abs(float(field_monitor.last_buddy_delta_sbp) - delta_sbp) < 1e-6
        and abs(float(field_monitor.last_buddy_delta_dbp) - delta_dbp) < 1e-6
    ):
        recent = s.list_buddy_checks(limit=1, monitor_id=field_monitor.id)
        if (
            recent
            and recent[0].field_monitor_id == field_monitor.id
            and recent[0].reference_monitor_id == ref_monitor.id
            and abs(float(recent[0].delta_sbp) - delta_sbp) < 1e-6
            and abs(float(recent[0].delta_dbp) - delta_dbp) < 1e-6
        ):
            preview = evaluate_buddy_check(
                field_monitor=field_monitor,
                ref_monitor=ref_monitor,
                field_sbp=float(req.field_sbp),
                field_dbp=f_dbp,
                ref_sbp=float(req.reference_sbp),
                ref_dbp=r_dbp,
                check_id=recent[0].check_id,
                tolerance=spec.buddy_tolerance,
                unit=spec.unit,
                has_secondary=has_secondary,
            )
            delta_str = f"Δ{delta_sbp:+.2f}/{delta_dbp:+.2f} {spec.unit}" if has_secondary else f"Δ{delta_sbp:+.2f} {spec.unit}"
            return preview.model_copy(
                update={
                    "old_prior_reliable": field_monitor.prior_reliable,
                    "new_prior_reliable": field_monitor.prior_reliable,
                    "new_status": field_monitor.status,
                    "explanation": (
                        f"Identical paired check ({delta_str}) already recorded "
                        f"against {ref_monitor.id}. Prior reliability remains "
                        f"{field_monitor.prior_reliable * 100:.0f}% (no double-counting)."
                    ),
                }
            )

    response = evaluate_buddy_check(
        field_monitor=field_monitor,
        ref_monitor=ref_monitor,
        field_sbp=float(req.field_sbp),
        field_dbp=f_dbp,
        ref_sbp=float(req.reference_sbp),
        ref_dbp=r_dbp,
        tolerance=spec.buddy_tolerance,
        unit=spec.unit,
        has_secondary=has_secondary,
    )
    s.save_buddy_check(response)
    return response


@app.get("/api/dashboard", response_model=DashboardSummary)
def get_dashboard() -> DashboardSummary:
    return _get_store().get_dashboard_summary()


@app.post("/api/demo/reset")
def reset_demo() -> dict[str, Any]:
    s = _get_store()
    s.reset_demo()
    return {
        "status": "reset",
        "monitors": len(s.list_monitors()),
        "readings": len(s.list_readings()),
    }


@app.get("/api/device-specs", response_model=list[DeviceSpec])
def list_device_specs() -> list[DeviceSpec]:
    return get_all_device_specs()


@app.get("/api/devices/samples")
def list_multi_device_samples() -> dict[str, list[dict[str, Any]]]:
    return get_multi_device_samples()


@app.post("/api/devices/verify", response_model=MultiDeviceVerifyResponse)
def verify_any_device(req: MultiDeviceVerifyRequest) -> MultiDeviceVerifyResponse:
    s = _get_store()
    monitor = s.get_monitor(req.monitor_id)
    if monitor is None:
        raise HTTPException(status_code=404, detail=f"Device '{req.monitor_id}' not found.")

    if req.image_hash and not req.is_duplicate_photo:
        if s.find_image_hash(req.image_hash) is not None:
            req = req.model_copy(update={"is_duplicate_photo": True})

    response = verify_multi_device(req, monitor)
    if req.image_hash and response.next_step != "Reject":
        s.check_and_record_hash(req.image_hash, response.reading_id)
    return response


@app.post("/api/tts")
def tts(req: TTSRequest) -> dict[str, str]:
    return {
        "text": req.text,
        "language": req.language,
        "provider": "browser_speech_api",
    }


# Production SPA static hosting for single-container Cloud Run deployment
_ROOT = Path(__file__).resolve().parent.parent
_CANDIDATE_STATIC_DIRS = [_ROOT / "static", _ROOT / "frontend" / "dist"]
_STATIC_DIR = next((d for d in _CANDIDATE_STATIC_DIRS if (d / "index.html").is_file()), None)

if _STATIC_DIR is not None:
    _STATIC_RESOLVED = _STATIC_DIR.resolve()
    _assets_dir = _STATIC_DIR / "assets"
    if _assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(_assets_dir)), name="assets")

    @app.get("/", include_in_schema=False)
    def serve_root() -> FileResponse:
        return FileResponse(str(_STATIC_DIR / "index.html"))

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str) -> FileResponse:
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found.")
        candidate = (_STATIC_DIR / full_path).resolve()
        # Prevent path traversal outside the static directory
        if candidate.is_relative_to(_STATIC_RESOLVED) and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(_STATIC_DIR / "index.html"))
