from __future__ import annotations

import asyncio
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


def test_draft_first_and_confirmed_ics_scheduling() -> None:
    async def _run() -> None:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(
            transport=transport, base_url="http://testserver"
        ) as client:
            demo_res = await client.post("/api/screen/load-demo")
            assert demo_res.status_code == 200
            session = demo_res.json()
            sid = session["session_id"]
            cid = session["candidates"][0]["candidate_id"]

            # Shortlist candidate first
            sl_res = await client.patch(
                f"/api/screen/{sid}/candidates/{cid}/status",
                json={"status": "shortlisted"},
            )
            assert sl_res.status_code == 200

            # 1. Draft invite must NOT change status to interview_scheduled
            draft_res = await client.post(
                f"/api/screen/{sid}/candidates/{cid}/invite/draft"
            )
            assert draft_res.status_code == 200
            draft = draft_res.json()
            assert draft["email_subject"]
            assert draft["email_body"]
            assert len(draft["prep_brief"]["demonstrated_strengths"]) >= 1

            check_sim = await client.post(f"/api/screen/{sid}/simulate", json={})
            cand_after_draft = next(
                c for c in check_sim.json()["candidates"] if c["candidate_id"] == cid
            )
            assert cand_after_draft["status"] == "shortlisted"
            assert len(cand_after_draft["review_history"]) == 1

            # 2. Validation check on invalid date
            bad_res = await client.post(
                f"/api/screen/{sid}/candidates/{cid}/invite/confirm",
                json={
                    "interview_date": "18-12-2026",
                    "start_time": "11:00",
                    "duration_minutes": 45,
                },
            )
            assert bad_res.status_code == 422

            # 3. Confirm schedule -> updates status, audit trail, and generates RFC 5545 .ics
            confirm_res = await client.post(
                f"/api/screen/{sid}/candidates/{cid}/invite/confirm",
                json={
                    "interview_date": "2026-12-18",
                    "start_time": "11:00",
                    "duration_minutes": 45,
                    "timezone": "Asia/Kolkata",
                    "interviewer_name": "Aryan Sharma",
                    "interview_round": "System Design",
                    "meeting_link": "https://meet.google.com/abc-defg-hij",
                },
            )
            assert confirm_res.status_code == 200
            confirmed = confirm_res.json()
            assert confirmed["status"] == "interview_scheduled"
            assert confirmed["review_history"][-1]["previous_status"] == "shortlisted"
            assert confirmed["review_history"][-1]["new_status"] == "interview_scheduled"

            ics = confirmed["ics_content"]
            assert "BEGIN:VCALENDAR" in ics
            assert "BEGIN:VEVENT" in ics
            assert f"UID:sophtrix-{sid}-{cid}@sophtrix.local" in ics
            assert "DTSTART;TZID=Asia/Kolkata:20261218T110000" in ics
            assert "DTEND;TZID=Asia/Kolkata:20261218T114500" in ics
            assert "END:VEVENT" in ics
            assert "END:VCALENDAR" in ics

    asyncio.run(_run())
