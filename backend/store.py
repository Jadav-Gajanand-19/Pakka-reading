"""Thread-safe SQLite persistence layer for Pakka Reading."""

from __future__ import annotations

import json
import os
import sqlite3
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Optional

from .models import (
    BuddyCheckResponse,
    ChecklistState,
    DashboardSummary,
    DeviceFlags,
    MonitorRecord,
    ReadingRecord,
)

DEFAULT_DB_PATH = Path(
    os.getenv("PAKKA_DB_PATH") or (Path(__file__).resolve().parent / "data" / "pakka.db")
)


def _ts_days_ago(days: int, hour: int = 10) -> str:
    dt = datetime.now(timezone.utc) - timedelta(days=days)
    return dt.replace(hour=hour, minute=15, second=0, microsecond=0).isoformat()


def _default_monitors() -> list[MonitorRecord]:
    return [
        MonitorRecord(
            id="MON-01",
            label="Omron HEM-7120 #1 (Reference)",
            device_type="bp_monitor",
            sub_centre="Sub-centre A",
            status="trusted",
            prior_reliable=0.95,
            base_sigma_sbp=3.0,
            base_sigma_dbp=2.0,
            last_buddy_delta_sbp=1,
            last_buddy_delta_dbp=0,
            last_buddy_check_days_ago=4,
            total_readings=142,
            drift_events=0,
            is_reference=True,
            notes="Reference-trusted BP monitor verified against clinic mercury sphygmomanometer.",
        ),
        MonitorRecord(
            id="MON-07",
            label="Field BP Monitor #7",
            device_type="bp_monitor",
            sub_centre="Sub-centre A",
            status="drifted",
            prior_reliable=0.42,
            base_sigma_sbp=6.5,
            base_sigma_dbp=4.0,
            last_buddy_delta_sbp=14,
            last_buddy_delta_dbp=9,
            last_buddy_check_days_ago=67,
            total_readings=89,
            drift_events=4,
            is_reference=False,
            notes="Overdue for calibration. Reads ~14/9 mmHg high in last paired check.",
        ),
        MonitorRecord(
            id="MON-02",
            label="Omron HEM-7120 #2",
            device_type="bp_monitor",
            sub_centre="Sub-centre B",
            status="trusted",
            prior_reliable=0.88,
            base_sigma_sbp=3.2,
            base_sigma_dbp=2.2,
            last_buddy_delta_sbp=3,
            last_buddy_delta_dbp=2,
            last_buddy_check_days_ago=12,
            total_readings=116,
            drift_events=1,
            is_reference=False,
            notes="Stable field unit with fresh AA batteries installed last week.",
        ),
        MonitorRecord(
            id="MON-04",
            label="Field BP Monitor #4",
            device_type="bp_monitor",
            sub_centre="Sub-centre C",
            status="overdue",
            prior_reliable=0.61,
            base_sigma_sbp=4.8,
            base_sigma_dbp=3.0,
            last_buddy_delta_sbp=7,
            last_buddy_delta_dbp=4,
            last_buddy_check_days_ago=48,
            total_readings=74,
            drift_events=2,
            is_reference=False,
            notes="Calibration check overdue (>30 days). Slight upward drift observed.",
        ),
        MonitorRecord(
            id="GLU-01",
            label="Accu-Chek Active #1",
            device_type="glucometer",
            sub_centre="Sub-centre A",
            status="trusted",
            prior_reliable=0.93,
            base_sigma_sbp=3.0,
            base_sigma_dbp=2.0,
            last_buddy_delta_sbp=0,
            last_buddy_delta_dbp=0,
            last_buddy_check_days_ago=6,
            total_readings=95,
            drift_events=0,
            is_reference=False,
            notes="Passed control solution check within ±5% range.",
        ),
        MonitorRecord(
            id="GLU-04",
            label="Field Glucometer #4",
            device_type="glucometer",
            sub_centre="Sub-centre B",
            status="overdue",
            prior_reliable=0.58,
            base_sigma_sbp=4.5,
            base_sigma_dbp=3.0,
            last_buddy_delta_sbp=0,
            last_buddy_delta_dbp=0,
            last_buddy_check_days_ago=41,
            total_readings=52,
            drift_events=1,
            is_reference=False,
            notes="Control strip check overdue. Replace strip vial after moisture exposure.",
        ),
        MonitorRecord(
            id="HB-01",
            label="Clinic Hemoglobin Analyzer #1 (Ref)",
            device_type="hemoglobin_meter",
            sub_centre="Sub-centre A",
            status="trusted",
            prior_reliable=0.94,
            base_sigma_sbp=0.4,
            base_sigma_dbp=0.0,
            last_buddy_delta_sbp=0,
            last_buddy_delta_dbp=0,
            last_buddy_check_days_ago=6,
            total_readings=88,
            drift_events=0,
            is_reference=True,
            notes="Reference-calibrated optical analyzer verified with control cuvette.",
        ),
        MonitorRecord(
            id="HB-02",
            label="Digital Hemoglobin Meter #2",
            device_type="hemoglobin_meter",
            sub_centre="Sub-centre C",
            status="watch",
            prior_reliable=0.84,
            base_sigma_sbp=0.6,
            base_sigma_dbp=0.0,
            last_buddy_delta_sbp=0,
            last_buddy_delta_dbp=0,
            last_buddy_check_days_ago=19,
            total_readings=63,
            drift_events=1,
            is_reference=False,
            notes="Cuvette optical window cleaned; monitor next 10 readings.",
        ),
        MonitorRecord(
            id="OX-01",
            label="Fingertip Pulse Oximeter #1",
            device_type="pulse_oximeter",
            sub_centre="Sub-centre A",
            status="trusted",
            prior_reliable=0.94,
            base_sigma_sbp=1.4,
            base_sigma_dbp=2.0,
            last_buddy_delta_sbp=0,
            last_buddy_delta_dbp=0,
            last_buddy_check_days_ago=5,
            total_readings=110,
            drift_events=0,
            is_reference=True,
            notes="Verified against clinic reference oximeter within ±1% SpO₂.",
        ),
        MonitorRecord(
            id="OX-03",
            label="Field Pulse Oximeter #3",
            device_type="pulse_oximeter",
            sub_centre="Sub-centre B",
            status="drifted",
            prior_reliable=0.44,
            base_sigma_sbp=2.8,
            base_sigma_dbp=3.5,
            last_buddy_delta_sbp=-3,
            last_buddy_delta_dbp=0,
            last_buddy_check_days_ago=54,
            total_readings=48,
            drift_events=2,
            is_reference=False,
            notes="Low perfusion sensor intermittently under-reads SpO₂ by ~3%.",
        ),
        MonitorRecord(
            id="SCL-01",
            label="Digital Weighing Scale #1 (Ref)",
            device_type="weighing_scale",
            sub_centre="Sub-centre C",
            status="trusted",
            prior_reliable=0.96,
            base_sigma_sbp=0.25,
            base_sigma_dbp=0.0,
            last_buddy_delta_sbp=0,
            last_buddy_delta_dbp=0,
            last_buddy_check_days_ago=8,
            total_readings=134,
            drift_events=0,
            is_reference=True,
            notes="Zero-tare verified with 5 kg calibration weight.",
        ),
        MonitorRecord(
            id="SCL-02",
            label="Field Weighing Scale #2",
            device_type="weighing_scale",
            sub_centre="Sub-centre B",
            status="overdue",
            prior_reliable=0.62,
            base_sigma_sbp=0.5,
            base_sigma_dbp=0.0,
            last_buddy_delta_sbp=1,
            last_buddy_delta_dbp=0,
            last_buddy_check_days_ago=45,
            total_readings=59,
            drift_events=1,
            is_reference=False,
            notes="Needs flat-floor zero-tare verification against SCL-01.",
        ),
    ]


def _default_readings() -> list[ReadingRecord]:
    return [
        ReadingRecord(
            reading_id="RD-SEED-001",
            monitor_id="MON-01",
            sub_centre="Sub-centre A",
            sbp=118,
            dbp=76,
            pulse=72,
            next_step="Accept",
            urgency="normal",
            verified_urgent=False,
            decision_risk=0.0,
            posterior_reliable=0.95,
            nearest_cutoff="140/90",
            headline="Accept 118/76 mmHg — verified reliable",
            explanation="MON-01 is well calibrated and measurement conditions were clean.",
            recommended_action="Record the reading normally.",
            worker_context="Routine antenatal clinic screening",
            timestamp=_ts_days_ago(0, 8),
        ),
        ReadingRecord(
            reading_id="RD-SEED-002",
            monitor_id="MON-07",
            sub_centre="Sub-centre A",
            sbp=146,
            dbp=92,
            pulse=80,
            next_step="Switch",
            urgency="caution",
            verified_urgent=False,
            decision_risk=0.71,
            posterior_reliable=0.31,
            nearest_cutoff="140/90",
            headline="Switch monitor — MON-07 shows calibration drift",
            explanation="MON-07 has a recorded buddy-check offset of +14/+9 mmHg near the 140/90 cutoff.",
            recommended_action="Switch to MON-01 and re-measure.",
            worker_context="Afternoon NCD camp",
            flags=DeviceFlags(low_battery=True),
            timestamp=_ts_days_ago(1, 14),
        ),
        ReadingRecord(
            reading_id="RD-SEED-003",
            monitor_id="MON-02",
            sub_centre="Sub-centre B",
            sbp=112,
            dbp=72,
            pulse=74,
            next_step="Accept",
            urgency="normal",
            verified_urgent=False,
            decision_risk=0.04,
            posterior_reliable=0.81,
            nearest_cutoff="140/90",
            headline="Accept 112/72 mmHg — low decision risk (4.0%)",
            explanation="Minor setup noise detected, but reading is far below 140/90.",
            recommended_action="Record normally without repeat.",
            worker_context="Home visit follow-up",
            checklist=ChecklistState(rested_5_min=False, supported_back_arm=True, bare_upper_arm=True),
            timestamp=_ts_days_ago(1, 11),
        ),
        ReadingRecord(
            reading_id="RD-SEED-004",
            monitor_id="MON-04",
            sub_centre="Sub-centre C",
            sbp=142,
            dbp=88,
            pulse=78,
            next_step="Repeat",
            urgency="caution",
            verified_urgent=False,
            decision_risk=0.29,
            posterior_reliable=0.49,
            nearest_cutoff="140/90",
            headline="Borderline reading (142/88 mmHg) — repeat recommended",
            explanation="Overdue calibration and cuff noise create a 29% cutoff-flip risk.",
            recommended_action="Check cuff fit and repeat after 1 minute.",
            worker_context="Village health day",
            checklist=ChecklistState(rested_5_min=True, supported_back_arm=False, bare_upper_arm=True),
            timestamp=_ts_days_ago(2, 9),
        ),
        ReadingRecord(
            reading_id="RD-SEED-005",
            monitor_id="MON-01",
            sub_centre="Sub-centre A",
            sbp=186,
            dbp=114,
            pulse=96,
            next_step="Accept",
            urgency="verified_urgent",
            verified_urgent=True,
            decision_risk=0.03,
            posterior_reliable=0.97,
            nearest_cutoff="180/110",
            headline="Verified urgent reading (186/114 mmHg) — refer immediately",
            explanation="Critical BP confirmed on repeat reading.",
            recommended_action="Refer immediately per clinic protocol.",
            worker_context="Headache reported; confirmed on MON-01",
            timestamp=_ts_days_ago(3, 15),
        ),
        ReadingRecord(
            reading_id="RD-SEED-006",
            monitor_id="MON-07",
            sub_centre="Sub-centre A",
            sbp=150,
            dbp=95,
            pulse=84,
            next_step="Reject",
            urgency="caution",
            verified_urgent=False,
            decision_risk=0.58,
            posterior_reliable=0.22,
            nearest_cutoff="140/90",
            headline="Reading rejected — device or display error",
            explanation="Monitor reported cuff error E1 (air leak or improper cuff inflation).",
            recommended_action="Reseat the cuff and take a fresh reading.",
            worker_context="Cuff hose felt loose",
            flags=DeviceFlags(cuff_error="E1"),
            timestamp=_ts_days_ago(4, 12),
        ),
    ]


def _default_buddy_checks() -> list[BuddyCheckResponse]:
    return [
        BuddyCheckResponse(
            check_id="BC-SEED-001",
            field_monitor_id="MON-01",
            reference_monitor_id="MON-01",
            delta_sbp=1,
            delta_dbp=0,
            passed=True,
            old_prior_reliable=0.93,
            new_prior_reliable=0.95,
            new_status="trusted",
            explanation="Baseline verification against clinic mercury standard passed (±5 mmHg).",
            timestamp=_ts_days_ago(4, 10),
        ),
        BuddyCheckResponse(
            check_id="BC-SEED-002",
            field_monitor_id="MON-02",
            reference_monitor_id="MON-01",
            delta_sbp=3,
            delta_dbp=2,
            passed=True,
            old_prior_reliable=0.84,
            new_prior_reliable=0.88,
            new_status="trusted",
            explanation="Buddy check passed ISO 81060-2 tolerance against MON-01: Δ+3/+2 mmHg.",
            timestamp=_ts_days_ago(12, 11),
        ),
        BuddyCheckResponse(
            check_id="BC-SEED-003",
            field_monitor_id="MON-04",
            reference_monitor_id="MON-01",
            delta_sbp=7,
            delta_dbp=4,
            passed=False,
            old_prior_reliable=0.76,
            new_prior_reliable=0.61,
            new_status="overdue",
            explanation="Moderate upward drift (+7/+4 mmHg) logged; follow-up check overdue.",
            timestamp=_ts_days_ago(48, 13),
        ),
        BuddyCheckResponse(
            check_id="BC-SEED-004",
            field_monitor_id="MON-07",
            reference_monitor_id="MON-01",
            delta_sbp=14,
            delta_dbp=9,
            passed=False,
            old_prior_reliable=0.74,
            new_prior_reliable=0.42,
            new_status="drifted",
            explanation="Failed paired check against MON-01 with Δ+14/+9 mmHg drift; quarantine recommended.",
            timestamp=_ts_days_ago(67, 16),
        ),
    ]


class PakkaStore:
    """SQLite-backed thread-safe repository for monitors, readings, and buddy checks."""

    def __init__(self, db_path: Path | str | None = None) -> None:
        self.db_path = Path(db_path) if db_path else DEFAULT_DB_PATH
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._init_schema()
        self.seed_defaults(force=False)

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path), timeout=15.0, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_schema(self) -> None:
        with self._lock, self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS monitors (
                    id TEXT PRIMARY KEY,
                    label TEXT NOT NULL,
                    device_type TEXT NOT NULL,
                    sub_centre TEXT NOT NULL,
                    status TEXT NOT NULL,
                    prior_reliable REAL NOT NULL,
                    base_sigma_sbp REAL NOT NULL,
                    base_sigma_dbp REAL NOT NULL,
                    last_buddy_delta_sbp REAL NOT NULL,
                    last_buddy_delta_dbp REAL NOT NULL,
                    last_buddy_check_days_ago INTEGER NOT NULL,
                    total_readings INTEGER NOT NULL,
                    drift_events INTEGER NOT NULL,
                    is_reference INTEGER NOT NULL,
                    notes TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS readings (
                    reading_id TEXT PRIMARY KEY,
                    monitor_id TEXT NOT NULL,
                    sub_centre TEXT NOT NULL,
                    sbp INTEGER NOT NULL,
                    dbp INTEGER NOT NULL,
                    pulse INTEGER,
                    next_step TEXT NOT NULL,
                    urgency TEXT NOT NULL,
                    verified_urgent INTEGER NOT NULL,
                    decision_risk REAL NOT NULL,
                    posterior_reliable REAL NOT NULL,
                    nearest_cutoff TEXT NOT NULL,
                    headline TEXT NOT NULL,
                    explanation TEXT NOT NULL,
                    recommended_action TEXT NOT NULL,
                    worker_context TEXT NOT NULL,
                    image_hash TEXT NOT NULL,
                    is_duplicate_photo INTEGER NOT NULL,
                    repeat_of_reading_id TEXT,
                    flags_json TEXT NOT NULL,
                    checklist_json TEXT NOT NULL,
                    agent_mode TEXT NOT NULL,
                    timestamp TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS buddy_checks (
                    check_id TEXT PRIMARY KEY,
                    field_monitor_id TEXT NOT NULL,
                    reference_monitor_id TEXT NOT NULL,
                    delta_sbp REAL NOT NULL,
                    delta_dbp REAL NOT NULL,
                    passed INTEGER NOT NULL,
                    old_prior_reliable REAL NOT NULL,
                    new_prior_reliable REAL NOT NULL,
                    new_status TEXT NOT NULL,
                    explanation TEXT NOT NULL,
                    timestamp TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS image_hashes (
                    image_hash TEXT PRIMARY KEY,
                    reading_id TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                """
            )
            conn.commit()

    def seed_defaults(self, force: bool = False) -> None:
        """Seed initial monitors, readings, and buddy checks."""
        with self._lock, self._connect() as conn:
            if force:
                conn.execute("DELETE FROM image_hashes")
                conn.execute("DELETE FROM buddy_checks")
                conn.execute("DELETE FROM readings")
                conn.execute("DELETE FROM monitors")
            else:
                count = conn.execute("SELECT COUNT(*) FROM monitors").fetchone()[0]
                if count > 0:
                    return

            for m in _default_monitors():
                conn.execute(
                    """
                    INSERT INTO monitors (
                        id, label, device_type, sub_centre, status,
                        prior_reliable, base_sigma_sbp, base_sigma_dbp,
                        last_buddy_delta_sbp, last_buddy_delta_dbp,
                        last_buddy_check_days_ago, total_readings, drift_events,
                        is_reference, notes
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        m.id,
                        m.label,
                        m.device_type,
                        m.sub_centre,
                        m.status,
                        m.prior_reliable,
                        m.base_sigma_sbp,
                        m.base_sigma_dbp,
                        m.last_buddy_delta_sbp,
                        m.last_buddy_delta_dbp,
                        m.last_buddy_check_days_ago,
                        m.total_readings,
                        m.drift_events,
                        int(m.is_reference),
                        m.notes,
                    ),
                )

            for r in _default_readings():
                conn.execute(
                    """
                    INSERT INTO readings (
                        reading_id, monitor_id, sub_centre, sbp, dbp, pulse,
                        next_step, urgency, verified_urgent, decision_risk,
                        posterior_reliable, nearest_cutoff, headline, explanation,
                        recommended_action, worker_context, image_hash,
                        is_duplicate_photo, repeat_of_reading_id, flags_json,
                        checklist_json, agent_mode, timestamp
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        r.reading_id,
                        r.monitor_id,
                        r.sub_centre,
                        r.sbp,
                        r.dbp,
                        r.pulse,
                        r.next_step,
                        r.urgency,
                        int(r.verified_urgent),
                        r.decision_risk,
                        r.posterior_reliable,
                        r.nearest_cutoff,
                        r.headline,
                        r.explanation,
                        r.recommended_action,
                        r.worker_context,
                        r.image_hash,
                        int(r.is_duplicate_photo),
                        r.repeat_of_reading_id,
                        r.flags.model_dump_json(),
                        r.checklist.model_dump_json(),
                        r.agent_mode,
                        r.timestamp,
                    ),
                )

            for bc in _default_buddy_checks():
                conn.execute(
                    """
                    INSERT INTO buddy_checks (
                        check_id, field_monitor_id, reference_monitor_id,
                        delta_sbp, delta_dbp, passed, old_prior_reliable,
                        new_prior_reliable, new_status, explanation, timestamp
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        bc.check_id,
                        bc.field_monitor_id,
                        bc.reference_monitor_id,
                        bc.delta_sbp,
                        bc.delta_dbp,
                        int(bc.passed),
                        bc.old_prior_reliable,
                        bc.new_prior_reliable,
                        bc.new_status,
                        bc.explanation,
                        bc.timestamp,
                    ),
                )
            conn.commit()

    def reset_demo(self) -> None:
        """Reset the database to the initial seeded demo state."""
        self.seed_defaults(force=True)

    @staticmethod
    def _row_to_monitor(row: sqlite3.Row) -> MonitorRecord:
        return MonitorRecord(
            id=row["id"],
            label=row["label"],
            device_type=row["device_type"],
            sub_centre=row["sub_centre"],
            status=row["status"],
            prior_reliable=row["prior_reliable"],
            base_sigma_sbp=row["base_sigma_sbp"],
            base_sigma_dbp=row["base_sigma_dbp"],
            last_buddy_delta_sbp=row["last_buddy_delta_sbp"],
            last_buddy_delta_dbp=row["last_buddy_delta_dbp"],
            last_buddy_check_days_ago=row["last_buddy_check_days_ago"],
            total_readings=row["total_readings"],
            drift_events=row["drift_events"],
            is_reference=bool(row["is_reference"]),
            notes=row["notes"],
        )

    @staticmethod
    def _row_to_reading(row: sqlite3.Row) -> ReadingRecord:
        return ReadingRecord(
            reading_id=row["reading_id"],
            monitor_id=row["monitor_id"],
            sub_centre=row["sub_centre"],
            sbp=row["sbp"],
            dbp=row["dbp"],
            pulse=row["pulse"],
            next_step=row["next_step"],
            urgency=row["urgency"],
            verified_urgent=bool(row["verified_urgent"]),
            decision_risk=row["decision_risk"],
            posterior_reliable=row["posterior_reliable"],
            nearest_cutoff=row["nearest_cutoff"],
            headline=row["headline"],
            explanation=row["explanation"],
            recommended_action=row["recommended_action"],
            worker_context=row["worker_context"],
            image_hash=row["image_hash"],
            is_duplicate_photo=bool(row["is_duplicate_photo"]),
            repeat_of_reading_id=row["repeat_of_reading_id"],
            flags=DeviceFlags.model_validate(json.loads(row["flags_json"])),
            checklist=ChecklistState.model_validate(json.loads(row["checklist_json"])),
            agent_mode=row["agent_mode"],
            timestamp=row["timestamp"],
        )

    @staticmethod
    def _row_to_buddy_check(row: sqlite3.Row) -> BuddyCheckResponse:
        return BuddyCheckResponse(
            check_id=row["check_id"],
            field_monitor_id=row["field_monitor_id"],
            reference_monitor_id=row["reference_monitor_id"],
            delta_sbp=row["delta_sbp"],
            delta_dbp=row["delta_dbp"],
            passed=bool(row["passed"]),
            old_prior_reliable=row["old_prior_reliable"],
            new_prior_reliable=row["new_prior_reliable"],
            new_status=row["new_status"],
            explanation=row["explanation"],
            timestamp=row["timestamp"],
        )

    def list_monitors(self) -> list[MonitorRecord]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM monitors ORDER BY device_type, sub_centre, id"
            ).fetchall()
            return [self._row_to_monitor(r) for r in rows]

    def get_monitor(self, monitor_id: str) -> Optional[MonitorRecord]:
        with self._lock, self._connect() as conn:
            row = conn.execute("SELECT * FROM monitors WHERE id = ?", (monitor_id,)).fetchone()
            return self._row_to_monitor(row) if row else None

    def update_monitor(self, monitor: MonitorRecord) -> MonitorRecord:
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                UPDATE monitors SET
                    label = ?, device_type = ?, sub_centre = ?, status = ?,
                    prior_reliable = ?, base_sigma_sbp = ?, base_sigma_dbp = ?,
                    last_buddy_delta_sbp = ?, last_buddy_delta_dbp = ?,
                    last_buddy_check_days_ago = ?, total_readings = ?,
                    drift_events = ?, is_reference = ?, notes = ?
                WHERE id = ?
                """,
                (
                    monitor.label,
                    monitor.device_type,
                    monitor.sub_centre,
                    monitor.status,
                    monitor.prior_reliable,
                    monitor.base_sigma_sbp,
                    monitor.base_sigma_dbp,
                    monitor.last_buddy_delta_sbp,
                    monitor.last_buddy_delta_dbp,
                    monitor.last_buddy_check_days_ago,
                    monitor.total_readings,
                    monitor.drift_events,
                    int(monitor.is_reference),
                    monitor.notes,
                    monitor.id,
                ),
            )
            conn.commit()
        return monitor

    def save_reading(self, record: ReadingRecord) -> ReadingRecord:
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO readings (
                    reading_id, monitor_id, sub_centre, sbp, dbp, pulse,
                    next_step, urgency, verified_urgent, decision_risk,
                    posterior_reliable, nearest_cutoff, headline, explanation,
                    recommended_action, worker_context, image_hash,
                    is_duplicate_photo, repeat_of_reading_id, flags_json,
                    checklist_json, agent_mode, timestamp
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    record.reading_id,
                    record.monitor_id,
                    record.sub_centre,
                    record.sbp,
                    record.dbp,
                    record.pulse,
                    record.next_step,
                    record.urgency,
                    int(record.verified_urgent),
                    record.decision_risk,
                    record.posterior_reliable,
                    record.nearest_cutoff,
                    record.headline,
                    record.explanation,
                    record.recommended_action,
                    record.worker_context,
                    record.image_hash,
                    int(record.is_duplicate_photo),
                    record.repeat_of_reading_id,
                    record.flags.model_dump_json(),
                    record.checklist.model_dump_json(),
                    record.agent_mode,
                    record.timestamp,
                ),
            )
            conn.execute(
                "UPDATE monitors SET total_readings = total_readings + 1 WHERE id = ?",
                (record.monitor_id,),
            )
            conn.commit()
        return record

    def list_readings(
        self, limit: int = 50, monitor_id: Optional[str] = None
    ) -> list[ReadingRecord]:
        with self._lock, self._connect() as conn:
            if monitor_id:
                rows = conn.execute(
                    "SELECT * FROM readings WHERE monitor_id = ? ORDER BY timestamp DESC LIMIT ?",
                    (monitor_id, limit),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM readings ORDER BY timestamp DESC LIMIT ?", (limit,)
                ).fetchall()
            return [self._row_to_reading(r) for r in rows]

    def get_reading(self, reading_id: str) -> Optional[ReadingRecord]:
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM readings WHERE reading_id = ?", (reading_id,)
            ).fetchone()
            return self._row_to_reading(row) if row else None

    def save_buddy_check(self, check: BuddyCheckResponse) -> BuddyCheckResponse:
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO buddy_checks (
                    check_id, field_monitor_id, reference_monitor_id,
                    delta_sbp, delta_dbp, passed, old_prior_reliable,
                    new_prior_reliable, new_status, explanation, timestamp
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    check.check_id,
                    check.field_monitor_id,
                    check.reference_monitor_id,
                    check.delta_sbp,
                    check.delta_dbp,
                    int(check.passed),
                    check.old_prior_reliable,
                    check.new_prior_reliable,
                    check.new_status,
                    check.explanation,
                    check.timestamp,
                ),
            )
            drift_inc = 0 if check.passed else 1
            conn.execute(
                """
                UPDATE monitors SET
                    prior_reliable = ?,
                    status = ?,
                    last_buddy_delta_sbp = ?,
                    last_buddy_delta_dbp = ?,
                    last_buddy_check_days_ago = 0,
                    drift_events = drift_events + ?
                WHERE id = ?
                """,
                (
                    check.new_prior_reliable,
                    check.new_status,
                    check.delta_sbp,
                    check.delta_dbp,
                    drift_inc,
                    check.field_monitor_id,
                ),
            )
            conn.commit()
        return check

    def list_buddy_checks(
        self, limit: int = 50, monitor_id: Optional[str] = None
    ) -> list[BuddyCheckResponse]:
        with self._lock, self._connect() as conn:
            if monitor_id:
                rows = conn.execute(
                    """
                    SELECT * FROM buddy_checks
                    WHERE field_monitor_id = ? OR reference_monitor_id = ?
                    ORDER BY timestamp DESC LIMIT ?
                    """,
                    (monitor_id, monitor_id, limit),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM buddy_checks ORDER BY timestamp DESC LIMIT ?", (limit,)
                ).fetchall()
            return [self._row_to_buddy_check(r) for r in rows]

    def find_image_hash(self, image_hash: str) -> Optional[str]:
        """Read-only O(1) lookup against the indexed image_hashes table."""
        cleaned = image_hash.strip()
        if not cleaned:
            return None
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT reading_id FROM image_hashes WHERE image_hash = ?", (cleaned,)
            ).fetchone()
            return str(row["reading_id"]) if row is not None else None

    def check_and_record_hash(
        self, image_hash: str, reading_id: str
    ) -> tuple[bool, Optional[str]]:
        """Check if an image hash was already submitted; record it if new.

        Returns ``(is_duplicate, existing_reading_id)``.
        """
        cleaned = image_hash.strip()
        if not cleaned:
            return False, None

        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT reading_id FROM image_hashes WHERE image_hash = ?", (cleaned,)
            ).fetchone()
            if row is not None:
                return True, row["reading_id"]
            conn.execute(
                "INSERT INTO image_hashes (image_hash, reading_id, created_at) VALUES (?, ?, ?)",
                (cleaned, reading_id, datetime.now(timezone.utc).isoformat()),
            )
            conn.commit()
            return False, None

    def get_dashboard_summary(self) -> DashboardSummary:
        """Compute KPIs, sub-centre rollups, and maintenance queues for supervisors."""
        monitors = self.list_monitors()
        readings = self.list_readings(limit=200)
        buddy_checks = self.list_buddy_checks(limit=100)

        total_readings = len(readings)
        step_counts = {"Accept": 0, "Repeat": 0, "Switch": 0, "Reject": 0}
        verified_urgent_count = 0
        for r in readings:
            step_counts[r.next_step] = step_counts.get(r.next_step, 0) + 1
            if r.verified_urgent:
                verified_urgent_count += 1

        trusted_count = sum(1 for m in monitors if m.status == "trusted")
        watch_count = sum(1 for m in monitors if m.status == "watch")
        drifted_count = sum(1 for m in monitors if m.status == "drifted")
        overdue_count = sum(1 for m in monitors if m.status == "overdue")

        kpis: dict[str, Any] = {
            "fleet_reliability": round(
                sum(m.prior_reliable for m in monitors) / len(monitors), 3
            )
            if monitors
            else 0.0,
            "readings_verified": total_readings,
            "monitors_due_for_check": drifted_count + overdue_count,
            "urgent_escalations": verified_urgent_count,
            "total_monitors": len(monitors),
            "trusted_devices": trusted_count,
            "watch_devices": watch_count,
            "drifted_devices": drifted_count,
            "overdue_devices": overdue_count,
            "accepted_readings": step_counts["Accept"],
            "repeat_readings": step_counts["Repeat"],
            "switch_readings": step_counts["Switch"],
            "reject_readings": step_counts["Reject"],
            "buddy_checks_completed": len(buddy_checks),
            "accept_rate": round(step_counts["Accept"] / total_readings, 3)
            if total_readings
            else 0.0,
        }

        centres: dict[str, list[MonitorRecord]] = {}
        for m in monitors:
            centres.setdefault(m.sub_centre, []).append(m)

        sub_centre_summary: list[dict[str, Any]] = []
        for centre_name in sorted(centres.keys()):
            centre_monitors = centres[centre_name]
            centre_readings = [r for r in readings if r.sub_centre == centre_name]
            sub_centre_summary.append(
                {
                    "sub_centre": centre_name,
                    "monitor_count": len(centre_monitors),
                    "due_for_check": sum(
                        1 for m in centre_monitors if m.status in {"drifted", "overdue"}
                    ),
                    "trusted_count": sum(1 for m in centre_monitors if m.status == "trusted"),
                    "avg_reliability": round(
                        sum(m.prior_reliable for m in centre_monitors) / len(centre_monitors), 3
                    ),
                    "readings_logged": len(centre_readings),
                }
            )

        status_priority = {"drifted": 0, "overdue": 1, "watch": 2, "trusted": 3}
        monitors_needing_check = sorted(
            [m for m in monitors if m.status in {"drifted", "overdue", "watch"} or m.last_buddy_check_days_ago > 30],
            key=lambda m: (status_priority.get(m.status, 9), -m.last_buddy_check_days_ago),
        )

        return DashboardSummary(
            kpis=kpis,
            sub_centre_summary=sub_centre_summary,
            monitors_needing_check=monitors_needing_check,
            fleet_devices=monitors,
        )
