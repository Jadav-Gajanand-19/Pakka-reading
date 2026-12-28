"""Hybrid Google ADK + Gemini 2.5 Flash vision & explanation layer for Pakka Reading."""

from __future__ import annotations

import concurrent.futures
import hashlib
import json
import os
import re
from typing import Any

from dotenv import load_dotenv

from .models import DeviceFlags, VerifyReadingRequest, VerifyReadingResponse, VisionExtraction
from .samples import get_sample_by_id, get_sample_image_hash

load_dotenv()


def _get_api_key() -> str | None:
    return os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY") or None


def is_gemini_configured() -> bool:
    """Return True when a Gemini / Google API key is present in the environment."""
    return bool(_get_api_key())


def _extract_json_object(raw_text: str) -> dict[str, Any]:
    """Extract the first JSON object from a Gemini text response."""
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", cleaned, re.DOTALL)
        if match:
            return json.loads(match.group(0))
        raise


def _build_vision_extraction(**kwargs: Any) -> VisionExtraction:
    """Construct VisionExtraction robustly against optional model fields."""
    fields = getattr(VisionExtraction, "model_fields", {})
    if fields:
        filtered = {k: v for k, v in kwargs.items() if k in fields}
        return VisionExtraction(**filtered)
    return VisionExtraction(**kwargs)


def _build_device_flags(**kwargs: Any) -> DeviceFlags:
    fields = getattr(DeviceFlags, "model_fields", {})
    if fields:
        filtered = {k: v for k, v in kwargs.items() if k in fields}
        return DeviceFlags(**filtered)
    return DeviceFlags(**kwargs)


def extract_vision_from_image(
    image_bytes: bytes | None,
    mime_type: str = "image/jpeg",
    sample_id: str | None = None,
) -> VisionExtraction:
    """Extract structured BP readings and device flags from an LCD photo or sample scenario."""
    # Compute hash deterministically
    if sample_id:
        sample = get_sample_by_id(sample_id)
        if sample is not None:
            image_hash = (
                hashlib.sha256(image_bytes).hexdigest()
                if image_bytes
                else get_sample_image_hash(sample_id)
            )
            flags_raw = sample["flags"]
            device_flags = _build_device_flags(
                low_battery=bool(flags_raw.get("low_battery", False)),
                irregular_heartbeat=bool(flags_raw.get("irregular_heartbeat", False)),
                cuff_error=flags_raw.get("cuff_error"),
                glare_score=float(flags_raw.get("glare_score", 0.0)),
                blur_score=float(flags_raw.get("blur_score", 0.0)),
                motion_error=bool(flags_raw.get("motion_error", False)),
            )
            readable = (device_flags.cuff_error is None) and (sample["sbp"] is not None)
            return _build_vision_extraction(
                sbp=sample["sbp"],
                dbp=sample["dbp"],
                pulse=sample["pulse"],
                unit="mmHg",
                readable=readable,
                confidence=0.98 if readable else 0.96,
                flags=device_flags,
                image_hash=image_hash,
                is_duplicate_photo=False,
                duplicate_of_reading_id=None,
                source="simulated_demo",
                raw_notes=f"Loaded simulated demo scenario '{sample['title']}'.",
            )

    image_hash = hashlib.sha256(image_bytes or b"").hexdigest()
    if not image_bytes:
        return _build_vision_extraction(
            sbp=None,
            dbp=None,
            pulse=None,
            unit="mmHg",
            readable=False,
            confidence=0.0,
            flags=_build_device_flags(),
            image_hash=image_hash,
            is_duplicate_photo=False,
            duplicate_of_reading_id=None,
            source="manual",
            raw_notes="No image bytes or sample_id were provided.",
        )

    api_key = _get_api_key()
    if not api_key:
        return _build_vision_extraction(
            sbp=None,
            dbp=None,
            pulse=None,
            unit="mmHg",
            readable=False,
            confidence=0.0,
            flags=_build_device_flags(),
            image_hash=image_hash,
            is_duplicate_photo=False,
            duplicate_of_reading_id=None,
            source="manual",
            raw_notes=(
                "GEMINI_API_KEY / GOOGLE_API_KEY is not configured. "
                "Please enter values manually or pick a demo scenario."
            ),
        )

    prompt = (
        "You are a clinical BP monitor LCD vision extractor. "
        "Inspect the photo of a digital blood pressure monitor screen and return ONLY valid JSON "
        "with these exact keys:\n"
        "{\n"
        '  "sbp": integer or null,\n'
        '  "dbp": integer or null,\n'
        '  "pulse": integer or null,\n'
        '  "units": "mmHg",\n'
        '  "glare_score": float between 0.0 and 1.0,\n'
        '  "blur_score": float between 0.0 and 1.0,\n'
        '  "low_battery": boolean,\n'
        '  "irregular_heartbeat": boolean,\n'
        '  "cuff_error": string error code like "E1" or "E2", or null,\n'
        '  "readable": boolean,\n'
        '  "confidence": float between 0.0 and 1.0,\n'
        '  "notes": short string explaining what you see\n'
        "}\n"
        "If you see E1/E2/E3/Err or cannot reliably read SYS and DIA, set readable=false and cuff_error to the visible error code."
    )

    try:
        from google import genai
        from google.genai import types

        def _call_vision() -> Any:
            client = genai.Client(api_key=api_key)
            return client.models.generate_content(
                model="gemini-3.5-flash-lite",
                contents=[
                    types.Part.from_bytes(data=image_bytes, mime_type=mime_type or "image/jpeg"),
                    prompt,
                ],
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    temperature=0.0,
                ),
            )

        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
            response = pool.submit(_call_vision).result(timeout=8.0)
        data = _extract_json_object(response.text or "{}")
        glare_score = float(data.get("glare_score", 0.0) or 0.0)
        blur_score = float(data.get("blur_score", 0.0) or 0.0)
        low_battery = bool(data.get("low_battery", False))
        irregular_heartbeat = bool(data.get("irregular_heartbeat", False))
        raw_cuff_error = data.get("cuff_error", None)
        if isinstance(raw_cuff_error, bool):
            cuff_error = "E2" if raw_cuff_error else None
        elif isinstance(raw_cuff_error, str) and raw_cuff_error.strip():
            cuff_error = raw_cuff_error.strip()
        else:
            cuff_error = None
        readable = bool(data.get("readable", False)) and cuff_error is None
        confidence = float(data.get("confidence", 0.0) or 0.0)

        device_flags = _build_device_flags(
            low_battery=low_battery,
            irregular_heartbeat=irregular_heartbeat,
            cuff_error=cuff_error,
            glare_score=max(0.0, min(1.0, glare_score)),
            blur_score=max(0.0, min(1.0, blur_score)),
            motion_error=bool(data.get("motion_error", False)),
        )
        return _build_vision_extraction(
            sbp=data.get("sbp"),
            dbp=data.get("dbp"),
            pulse=data.get("pulse"),
            unit=str(data.get("units") or "mmHg"),
            readable=readable,
            confidence=max(0.0, min(1.0, confidence)),
            flags=device_flags,
            image_hash=image_hash,
            is_duplicate_photo=False,
            duplicate_of_reading_id=None,
            source="live_gemini",
            raw_notes=str(data.get("notes") or "Extracted with Gemini 3.5 Flash-Lite."),
        )
    except Exception as exc:
        return _build_vision_extraction(
            sbp=None,
            dbp=None,
            pulse=None,
            unit="mmHg",
            readable=False,
            confidence=0.0,
            flags=_build_device_flags(),
            image_hash=image_hash,
            is_duplicate_photo=False,
            duplicate_of_reading_id=None,
            source="manual",
            raw_notes=f"Gemini vision extraction failed ({exc.__class__.__name__}: {exc}). Enter values manually.",
        )


def _call_coach_llm(api_key: str, prompt: str) -> dict[str, str]:
    from google import genai
    from google.genai import types

    client = genai.Client(api_key=api_key)
    resp = client.models.generate_content(
        model="gemini-3.5-flash-lite",
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            temperature=0.25,
        ),
    )
    parsed = _extract_json_object(resp.text or "{}")
    return {
        "explanation": str(parsed.get("explanation") or "").strip(),
        "context_summary": str(parsed.get("context_summary") or "").strip(),
    }


def enhance_explanation_with_adk(
    req: VerifyReadingRequest,
    response: VerifyReadingResponse,
) -> VerifyReadingResponse:
    """Use Gemini 2.5 Flash as a Context + Coach Agent without mutating deterministic decisions."""
    api_key = _get_api_key()
    if not api_key:
        if hasattr(response, "agent_mode"):
            response.agent_mode = "deterministic_fallback"
        return response

    bayesian_dump = (
        response.bayesian.model_dump()
        if hasattr(response, "bayesian") and hasattr(response.bayesian, "model_dump")
        else getattr(response, "bayesian", {})
    )
    worker_context = getattr(req, "worker_context", "") or ""
    next_step = getattr(response, "next_step", "")
    verified_urgent = getattr(response, "verified_urgent", False)
    base_explanation = getattr(response, "explanation", "")

    prompt = (
        "You are the Context + Coach Agent for Pakka Reading, a clinical BP reading verification assistant "
        "used by frontline community health workers.\n"
        "Rewrite the explanation so it is warm, concise (2-3 sentences max), empathetic, and device-first "
        "(focus on monitor reliability and capture quality, never blaming the worker or patient).\n"
        "Do NOT invent numbers, do NOT contradict the deterministic next_step, and do NOT diagnose.\n"
        f"Deterministic next_step: {next_step}\n"
        f"Verified urgent: {verified_urgent}\n"
        f"Worker context: {worker_context}\n"
        f"Bayesian diagnostics: {json.dumps(bayesian_dump, default=str)}\n"
        f"Base explanation: {base_explanation}\n"
        'Return ONLY JSON: {"explanation": "...", "context_summary": "short 1-sentence summary"}'
    )

    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
            future = pool.submit(_call_coach_llm, api_key, prompt)
            result = future.result(timeout=3.5)

        if result.get("explanation") and hasattr(response, "explanation"):
            response.explanation = result["explanation"]
        if result.get("context_summary") and hasattr(response, "context_summary"):
            response.context_summary = result["context_summary"]
        if hasattr(response, "agent_mode"):
            response.agent_mode = "live_gemini"
        return response
    except Exception:
        if hasattr(response, "agent_mode"):
            response.agent_mode = "deterministic_fallback"
        return response
