from __future__ import annotations

import asyncio
import csv
import io
import os
import sys
from pathlib import Path

import httpx

os.environ["DATABASE_URL"] = "sqlite:///./sophtrix.db"
os.environ["GEMINI_API_KEY"] = ""
os.environ["GROQ_API_KEY"] = ""

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT_DIR / "backend"
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.copilot.sophtrix_copilot import answer_copilot_question
from app.models.schemas import ScoringWeights
from backend.app.main import app


def test_full_15_resume_evidence_to_action_pipeline() -> None:
    async def _run() -> None:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(
            transport=transport, base_url="http://testserver"
        ) as client:
            # 1. Screen all 15 synthetic resumes
            demo_res = await client.post("/api/screen/load-demo")
            assert demo_res.status_code == 200
            session = demo_res.json()
            sid = session["session_id"]
            candidates = session["candidates"]
            assert len(candidates) == 15

            top_cid = candidates[0]["candidate_id"]

            # 2. Shortlist status change -> Review History audit log
            patch_res = await client.patch(
                f"/api/screen/{sid}/candidates/{top_cid}/status",
                json={
                    "status": "shortlisted",
                    "decision_reason": "Top evidence-grounded fit",
                    "recruiter_notes": "Verified Python + FastAPI + PostgreSQL",
                },
            )
            assert patch_res.status_code == 200
            assert patch_res.json()["status"] == "shortlisted"
            assert len(patch_res.json()["review_history"]) == 1

            # 3. Draft Interview Prep (must NOT mutate status)
            draft_res = await client.post(
                f"/api/screen/{sid}/candidates/{top_cid}/invite/draft"
            )
            assert draft_res.status_code == 200
            assert len(draft_res.json()["prep_brief"]["demonstrated_strengths"]) >= 1

            # 4. Confirm .ics Calendar Export -> interview_scheduled
            confirm_res = await client.post(
                f"/api/screen/{sid}/candidates/{top_cid}/invite/confirm",
                json={
                    "interview_date": "2026-12-20",
                    "start_time": "14:00",
                    "duration_minutes": 45,
                    "timezone": "Asia/Kolkata",
                    "interviewer_name": "Principal Engineer",
                    "interview_round": "Technical Screen",
                    "meeting_link": "https://meet.google.com/sophtrix-e2e",
                },
            )
            assert confirm_res.status_code == 200
            conf_data = confirm_res.json()
            assert conf_data["status"] == "interview_scheduled"
            assert len(conf_data["review_history"]) == 2
            assert "BEGIN:VCALENDAR" in conf_data["ics_content"]
            assert "DTSTART;TZID=Asia/Kolkata:20261220T140000" in conf_data["ics_content"]
            assert "DTEND;TZID=Asia/Kolkata:20261220T144500" in conf_data["ics_content"]

            # 5. Export shortlist CSV contains scheduled candidate
            csv_res = await client.get(f"/api/screen/{sid}/export-shortlist")
            assert csv_res.status_code == 200
            rows = list(csv.reader(io.StringIO(csv_res.text)))
            assert len(rows) == 2
            assert rows[1][6] == "interview_scheduled"

            # 6. Ask Sophtrix Copilot Q&A (offline BGE / deterministic mode)
            ask_res = await client.post(
                f"/api/screen/{sid}/ask",
                json={"question": "Why is #1 ranked above #2?"},
            )
            assert ask_res.status_code == 200
            ask_data = ask_res.json()
            assert ask_data["intent"] == "ranking_explanation"
            assert ask_data["engine_mode"] in ("bge_deterministic", "keyword_deterministic")
            assert len(ask_data["score_comparisons"]) == 2

            # 7. Explicit missing-key + no-embedder keyword fallback check
            kw_res = answer_copilot_question(
                question="Who has demonstrated Docker & FastAPI?",
                candidates=candidates,
                parsed_resumes_by_id={
                    c["candidate_id"]: {"raw_text": ""} for c in candidates
                },
                weights=ScoringWeights(),
                blind_mode=False,
                allow_external_llm=False,
                embedder=False,  # forces keyword fallback if embedder fails .encode
            )
            assert kw_res.engine_mode == "keyword_deterministic"
            assert len(kw_res.citations) >= 1

    asyncio.run(_run())
