"""Smoke test suite for Pakka Reading backend API & Bayesian Risk Engine."""

from fastapi.testclient import TestClient

from backend.main import app


def run_tests() -> None:
    with TestClient(app) as client:
        h = client.get("/api/health").json()
        print("HEALTH:", h)
        assert h["status"] == "ok"

        client.post("/api/demo/reset")

        monitors = client.get("/api/monitors").json()
        assert len(monitors) == 12
        print("MONITORS:", len(monitors), [m["id"] for m in monitors])

        samples = client.get("/api/samples").json()
        assert len(samples["scenarios"]) == 6
        assert "reference" in samples["buddy_check_pair"]
        assert "field" in samples["buddy_check_pair"]
        print("SAMPLES:", [s["id"] for s in samples["scenarios"]])

        def verify(label: str, payload: dict) -> dict:
            r = client.post("/api/readings/verify", json=payload)
            assert r.status_code == 200, r.text
            d = r.json()
            print(
                f"CASE {label:32s} -> next_step={d['next_step']:6s} "
                f"urgency={d['urgency']:15s} verified_urgent={str(d['verified_urgent']):5s} "
                f"risk={d['bayesian']['decision_risk']:.3f} "
                f"post={d['bayesian']['posterior_reliable']:.2f}"
            )
            return d

        clean = verify(
            "clean_112_72_MON01",
            {
                "monitor_id": "MON-01",
                "sbp": 112,
                "dbp": 72,
                "pulse": 68,
                "checklist": {"rested_5_min": True, "supported_back_arm": True, "bare_upper_arm": True},
                "flags": {},
                "worker_context": "",
                "image_hash": "h1",
            },
        )
        assert clean["next_step"] == "Accept"

        noisy_low = verify(
            "noisy_112_72_MON01",
            {
                "monitor_id": "MON-01",
                "sbp": 112,
                "dbp": 72,
                "pulse": 70,
                "checklist": {"rested_5_min": False, "supported_back_arm": True, "bare_upper_arm": True},
                "flags": {"glare_score": 0.4},
                "worker_context": "walked in from heat",
                "image_hash": "h2",
            },
        )
        assert noisy_low["next_step"] == "Accept"

        drifted = verify(
            "borderline_144_92_MON07",
            {
                "monitor_id": "MON-07",
                "sbp": 144,
                "dbp": 92,
                "pulse": 76,
                "checklist": {"rested_5_min": True, "supported_back_arm": True, "bare_upper_arm": True},
                "flags": {},
                "worker_context": "",
                "image_hash": "h3",
            },
        )
        assert drifted["next_step"] == "Switch"

        trusted_borderline = verify(
            "borderline_144_92_MON01_clean",
            {
                "monitor_id": "MON-01",
                "sbp": 144,
                "dbp": 92,
                "pulse": 76,
                "checklist": {"rested_5_min": True, "supported_back_arm": True, "bare_upper_arm": True},
                "flags": {},
                "worker_context": "",
                "image_hash": "h4",
            },
        )
        assert trusted_borderline["next_step"] == "Accept"

        noisy_borderline = verify(
            "borderline_144_92_MON01_noisy",
            {
                "monitor_id": "MON-01",
                "sbp": 144,
                "dbp": 92,
                "pulse": 80,
                "checklist": {"rested_5_min": False, "supported_back_arm": True, "bare_upper_arm": True},
                "flags": {"low_battery": True, "glare_score": 0.48},
                "worker_context": "bright sun",
                "image_hash": "h5",
            },
        )
        assert noisy_borderline["next_step"] == "Repeat"

        u1 = verify(
            "urgent_186_114_first",
            {
                "monitor_id": "MON-01",
                "sbp": 186,
                "dbp": 114,
                "pulse": 96,
                "checklist": {"rested_5_min": True, "supported_back_arm": True, "bare_upper_arm": True},
                "flags": {"irregular_heartbeat": True},
                "worker_context": "mild headache",
                "image_hash": "h6",
            },
        )
        assert u1["next_step"] == "Repeat" and not u1["verified_urgent"]

        u2 = verify(
            "urgent_186_114_repeat",
            {
                "monitor_id": "MON-01",
                "sbp": 184,
                "dbp": 112,
                "pulse": 94,
                "checklist": {"rested_5_min": True, "supported_back_arm": True, "bare_upper_arm": True},
                "flags": {},
                "worker_context": "repeat confirmation",
                "image_hash": "h7",
                "repeat_of_reading_id": u1["reading_id"],
                "prior_sbp": 186,
                "prior_dbp": 114,
            },
        )
        assert u2["verified_urgent"] is True and u2["urgency"] == "verified_urgent"

        cuff_err = verify(
            "cuff_error_E2",
            {
                "monitor_id": "MON-01",
                "sbp": 130,
                "dbp": 80,
                "pulse": 70,
                "checklist": {"rested_5_min": True, "supported_back_arm": True, "bare_upper_arm": True},
                "flags": {"cuff_error": "E2"},
                "worker_context": "",
                "image_hash": "h8",
            },
        )
        assert cuff_err["next_step"] == "Reject"

        # Duplicate photo hash check
        dup = verify(
            "duplicate_photo_hash",
            {
                "monitor_id": "MON-01",
                "sbp": 112,
                "dbp": 72,
                "pulse": 68,
                "checklist": {"rested_5_min": True, "supported_back_arm": True, "bare_upper_arm": True},
                "flags": {},
                "worker_context": "",
                "image_hash": "h1",
            },
        )
        assert dup["next_step"] == "Repeat"

        # Buddy check drift detection
        bc = client.post(
            "/api/buddy-check",
            json={
                "field_monitor_id": "MON-07",
                "reference_monitor_id": "MON-01",
                "field_sbp": 138,
                "field_dbp": 88,
                "reference_sbp": 122,
                "reference_dbp": 78,
            },
        ).json()
        print(
            f"BUDDY CHECK FAIL -> delta={bc['delta_sbp']:+.1f}/{bc['delta_dbp']:+.1f} "
            f"passed={bc['passed']} prior={bc['old_prior_reliable']}->{bc['new_prior_reliable']} "
            f"status={bc['new_status']}"
        )
        assert bc["passed"] is False and bc["delta_sbp"] == 16 and bc["delta_dbp"] == 10

        dash = client.get("/api/dashboard").json()
        print("DASHBOARD KPIs:", dash["kpis"])
        assert dash["kpis"]["total_monitors"] == 12

        ext = client.post("/api/vision/extract", data={"sample_id": "borderline_drifted"}).json()
        print("VISION SAMPLE:", ext["sbp"], ext["dbp"], ext["source"], ext["flags"])
        assert ext["sbp"] == 144 and ext["dbp"] == 92 and ext["source"] == "simulated_demo"

        # --- Security & Clinical Safety Regression Tests ---
        # 1. Duplicate photo on critical repeat MUST NOT confirm Verified Urgent
        dup_urgent = verify(
            "duplicate_urgent_blocked",
            {
                "monitor_id": "MON-01",
                "sbp": 186,
                "dbp": 114,
                "pulse": 96,
                "checklist": {"rested_5_min": True, "supported_back_arm": True, "bare_upper_arm": True},
                "flags": {},
                "worker_context": "",
                "image_hash": "h6",  # SAME hash as u1!
                "repeat_of_reading_id": u1["reading_id"],
                "prior_sbp": 186,
                "prior_dbp": 114,
            },
        )
        assert dup_urgent["verified_urgent"] is False and dup_urgent["next_step"] == "Repeat" and dup_urgent["urgency"] == "high"

        # 2. Narrow pulse pressure (<10 mmHg) -> Reject
        narrow = verify(
            "narrow_pulse_pressure",
            {
                "monitor_id": "MON-01",
                "sbp": 120,
                "dbp": 115,
                "pulse": 72,
                "checklist": {"rested_5_min": True, "supported_back_arm": True, "bare_upper_arm": True},
                "flags": {},
                "image_hash": "h_narrow",
            },
        )
        assert narrow["next_step"] == "Reject"

        # 3. Implausible pulse rate -> Reject
        bad_pulse = verify(
            "implausible_pulse_350",
            {
                "monitor_id": "MON-01",
                "sbp": 120,
                "dbp": 80,
                "pulse": 350,
                "checklist": {"rested_5_min": True, "supported_back_arm": True, "bare_upper_arm": True},
                "flags": {},
                "image_hash": "h_badpulse",
            },
        )
        assert bad_pulse["next_step"] == "Reject"

        # 4. Rejected reading hash MUST NOT poison image_hashes table
        assert client.post("/api/vision/extract", data={"sample_id": "cuff_error_e2"}).json()["is_duplicate_photo"] is False

        # 5. Spoofed prior_sbp=186 overridden by real stored reading (clean=112/72)
        spoofed = verify(
            "spoofed_prior_blocked",
            {
                "monitor_id": "MON-01",
                "sbp": 186,
                "dbp": 114,
                "pulse": 96,
                "checklist": {"rested_5_min": True, "supported_back_arm": True, "bare_upper_arm": True},
                "flags": {},
                "image_hash": "h_spoof",
                "repeat_of_reading_id": clean["reading_id"],  # 112/72!
                "prior_sbp": 186,
                "prior_dbp": 114,
            },
        )
        assert spoofed["verified_urgent"] is False and spoofed["next_step"] == "Repeat"

        # 6. Buddy Check validation guards
        r_self = client.post(
            "/api/buddy-check",
            json={"field_monitor_id": "MON-01", "reference_monitor_id": "MON-01", "field_sbp": 120, "field_dbp": 80, "reference_sbp": 120, "reference_dbp": 80},
        )
        assert r_self.status_code == 400

        r_glu = client.post(
            "/api/buddy-check",
            json={"field_monitor_id": "GLU-01", "reference_monitor_id": "MON-01", "field_sbp": 120, "field_dbp": 80, "reference_sbp": 120, "reference_dbp": 80},
        )
        assert r_glu.status_code == 400

        r_drifted_ref = client.post(
            "/api/buddy-check",
            json={"field_monitor_id": "MON-02", "reference_monitor_id": "MON-07", "field_sbp": 120, "field_dbp": 80, "reference_sbp": 120, "reference_dbp": 80},
        )
        assert r_drifted_ref.status_code == 400

        r_bad_bp = client.post(
            "/api/buddy-check",
            json={"field_monitor_id": "MON-02", "reference_monitor_id": "MON-01", "field_sbp": 80, "field_dbp": 120, "reference_sbp": 120, "reference_dbp": 80},
        )
        assert r_bad_bp.status_code == 400

        # 7. Non-image upload rejected
        r_mime = client.post("/api/vision/extract", files={"file": ("note.txt", b"hello", "text/plain")})
        assert r_mime.status_code == 400

        print("ALL REGRESSION & SECURITY TESTS PASSED!")

        client.post("/api/demo/reset")
        print("ALL BACKEND TESTS PASSED!")


if __name__ == "__main__":
    run_tests()
