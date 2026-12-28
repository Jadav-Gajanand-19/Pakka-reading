"""Targeted audit & regression unit tests for Pakka Reading v2 hardening."""

from __future__ import annotations

import base64
import math

from fastapi.testclient import TestClient

from backend.bayesian_engine import _clamp, _norm_cdf, _normal_bayesian_update
from backend.main import app
from backend.samples import generate_bp_lcd_svg


def run_audit_tests() -> None:
    # 1. NaN / Infinity safety in Bayesian math primitives
    assert _clamp(float("nan"), 0.0, 1.0) == 0.0
    assert _clamp(float("inf"), 0.0, 1.0) == 0.0
    assert 0.0 <= _norm_cdf(float("nan"), 0.0, 1.0) <= 1.0
    m, s = _normal_bayesian_update(float("nan"), float("inf"), 10.0, 0.0)
    assert math.isfinite(m) and math.isfinite(s) and s > 0.0
    print("[PASS] NaN/Inf Bayesian math guards")

    # 2. SVG XML injection escaping
    data_url = generate_bp_lcd_svg(120, 80, 72, brand='<script>alert("xss")</script>')
    svg_text = base64.b64decode(data_url.split(",", 1)[1]).decode("utf-8")
    assert "<script>" not in svg_text and "&lt;script&gt;" in svg_text
    print("[PASS] Backend SVG XML escaping")

    with TestClient(app) as client:
        client.post("/api/demo/reset")

        # 3. Scale float drift (Δ=+1.8 kg >> ±0.5 kg) MUST flag drifted (not falsely pass BP ±5!)
        r_scl_bad = client.post(
            "/api/buddy-check",
            json={
                "field_monitor_id": "SCL-02",
                "reference_monitor_id": "SCL-01",
                "field_sbp": 66.8,
                "reference_sbp": 65.0,
            },
        )
        assert r_scl_bad.status_code == 200, r_scl_bad.text
        d_scl = r_scl_bad.json()
        print("SCALE +1.8kg:", d_scl["decision_state"], "delta=", d_scl["delta_sbp"], "P_tol=", d_scl["prob_within_iso_combined"])
        assert d_scl["decision_state"] == "drifted"
        assert abs(d_scl["delta_sbp"] - 1.8) < 1e-6

        # Ensure SQLite preserved decimal delta (1.8, not rounded 2!)
        m_scl = client.get("/api/monitors/SCL-02").json()
        assert abs(float(m_scl["last_buddy_delta_sbp"]) - 1.8) < 1e-6
        print("[PASS] Decimal float delta preserved in SQLite")

        # 4. Hemoglobinometer float check: +0.1 g/dL calibrated vs +2.0 g/dL drifted
        client.post("/api/demo/reset")
        r_hb_ok = client.post(
            "/api/buddy-check",
            json={
                "field_monitor_id": "HB-02",
                "reference_monitor_id": "HB-01",
                "field_sbp": 12.6,
                "reference_sbp": 12.5,
            },
        ).json()
        print("HB +0.1 g/dL:", r_hb_ok["decision_state"], "P_tol=", r_hb_ok["prob_within_iso_combined"])
        assert r_hb_ok["decision_state"] == "calibrated"

        client.post("/api/demo/reset")
        r_hb_bad = client.post(
            "/api/buddy-check",
            json={
                "field_monitor_id": "HB-02",
                "reference_monitor_id": "HB-01",
                "field_sbp": 14.5,
                "reference_sbp": 12.5,
            },
        ).json()
        print("HB +2.0 g/dL:", r_hb_bad["decision_state"], "P_tol=", r_hb_bad["prob_within_iso_combined"])
        assert r_hb_bad["decision_state"] == "drifted"

        # 5. Glucometer +12 mg/dL (within ±15 mg/dL tolerance!) MUST NOT falsely flag drifted
        client.post("/api/demo/reset")
        r_glu_ok = client.post(
            "/api/buddy-check",
            json={
                "field_monitor_id": "GLU-04",
                "reference_monitor_id": "GLU-01",
                "field_sbp": 112,
                "reference_sbp": 100,
            },
        ).json()
        print("GLU +12 mg/dL:", r_glu_ok["decision_state"], "P_tol=", r_glu_ok["prob_within_iso_combined"])
        assert r_glu_ok["decision_state"] != "drifted"

        # 6. Duplicate hash O(1) idempotency across float Buddy Checks
        r_glu_dup = client.post(
            "/api/buddy-check",
            json={
                "field_monitor_id": "GLU-04",
                "reference_monitor_id": "GLU-01",
                "field_sbp": 112,
                "reference_sbp": 100,
            },
        ).json()
        assert r_glu_dup["old_prior_reliable"] == r_glu_dup["new_prior_reliable"]
        print("[PASS] Float Buddy Check idempotency")

        client.post("/api/demo/reset")
        print("ALL AUDIT HARDENING TESTS PASSED!")


if __name__ == "__main__":
    run_audit_tests()
