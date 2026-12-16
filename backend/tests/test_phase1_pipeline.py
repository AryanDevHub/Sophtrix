from __future__ import annotations

import asyncio
import csv
import io
import os
import sys
from pathlib import Path

import httpx

# Ensure tests run fast offline against local SQLite
os.environ["DATABASE_URL"] = "sqlite:///./sophtrix.db"

ROOT_DIR = Path(__file__).resolve().parents[2]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from backend.app.main import app


def test_session_scoped_status_audit_and_csv_export() -> None:
    async def _run() -> None:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(
            transport=transport, base_url="http://testserver"
        ) as client:
            # Create two independent sessions from the demo dataset
            s1_res = await client.post("/api/screen/load-demo")
            assert s1_res.status_code == 200
            s1 = s1_res.json()
            s1_id = s1["session_id"]

            s2_res = await client.post("/api/screen/load-demo")
            assert s2_res.status_code == 200
            s2 = s2_res.json()
            s2_id = s2["session_id"]

            top_cid = s1["candidates"][0]["candidate_id"]
            second_cid = s1["candidates"][1]["candidate_id"]

            # Default status must be unreviewed
            assert s1["candidates"][0]["status"] == "unreviewed"

            # Update top candidate in session 1 to shortlisted
            p1 = await client.patch(
                f"/api/screen/{s1_id}/candidates/{top_cid}/status",
                json={
                    "status": "shortlisted",
                    "decision_reason": "Strong FastAPI + PostgreSQL proof",
                    "recruiter_notes": "Advance to technical round",
                    "reviewer": "Lead Recruiter",
                },
            )
            assert p1.status_code == 200
            p1_body = p1.json()
            assert p1_body["status"] == "shortlisted"
            assert len(p1_body["review_history"]) == 1
            assert p1_body["review_history"][0]["previous_status"] == "unreviewed"
            assert p1_body["review_history"][0]["new_status"] == "shortlisted"

            # Transition to interview_scheduled and verify immutable audit trail
            p2 = await client.patch(
                f"/api/screen/{s1_id}/candidates/{top_cid}/status",
                json={
                    "status": "interview_scheduled",
                    "decision_reason": "Panel confirmed",
                },
            )
            assert p2.status_code == 200
            p2_body = p2.json()
            assert p2_body["status"] == "interview_scheduled"
            assert len(p2_body["review_history"]) == 2
            assert p2_body["review_history"][1]["previous_status"] == "shortlisted"
            assert p2_body["review_history"][1]["new_status"] == "interview_scheduled"

            # Put second candidate on hold (should NOT appear in shortlist CSV)
            p_hold = await client.patch(
                f"/api/screen/{s1_id}/candidates/{second_cid}/status",
                json={"status": "on_hold"},
            )
            assert p_hold.status_code == 200

            # Session 2 must remain isolated (unreviewed)
            sim_s2 = await client.post(f"/api/screen/{s2_id}/simulate", json={})
            assert sim_s2.status_code == 200
            s2_top = next(
                c for c in sim_s2.json()["candidates"] if c["candidate_id"] == top_cid
            )
            assert s2_top["status"] == "unreviewed"
            assert s2_top["review_history"] == []

            # Export shortlist CSV (non-blind)
            csv_res = await client.get(f"/api/screen/{s1_id}/export-shortlist")
            assert csv_res.status_code == 200
            assert "text/csv" in csv_res.headers["content-type"]
            rows = list(csv.reader(io.StringIO(csv_res.text)))
            assert len(rows) == 2  # Header + 1 scheduled candidate
            assert rows[1][6] == "interview_scheduled"

            # Export shortlist CSV (blind=true)
            blind_res = await client.get(
                f"/api/screen/{s1_id}/export-shortlist?blind=true"
            )
            assert blind_res.status_code == 200
            blind_rows = list(csv.reader(io.StringIO(blind_res.text)))
            assert blind_rows[1][1].startswith("Candidate #")

            # Invalid status should fail validation (422)
            bad = await client.patch(
                f"/api/screen/{s1_id}/candidates/{top_cid}/status",
                json={"status": "invalid_stage"},
            )
            assert bad.status_code == 422

    asyncio.run(_run())
