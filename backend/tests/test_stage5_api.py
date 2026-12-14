from __future__ import annotations

import asyncio
import os
import sys
from pathlib import Path

import httpx

# Ensure API tests always run fast offline against local SQLite
os.environ["DATABASE_URL"] = "sqlite:///./sophtrix.db"

ROOT_DIR = Path(__file__).resolve().parents[2]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from backend.app.main import app


def test_health_and_jd_analyze_unrealistic_warning() -> None:
    async def _run() -> None:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(
            transport=transport, base_url="http://testserver"
        ) as client:
            health = await client.get("/health")
            assert health.status_code == 200
            assert health.json()["status"] == "ok"

            jd_res = await client.post(
                "/api/jd/analyze",
                data={
                    "jd_text": (
                        "Junior Full-Stack Developer\n"
                        "At least 1 year of experience\n"
                        "Required Skills\n"
                        "- Python, FastAPI, Docker, AWS, React, Node.js, PostgreSQL, Redis, Kubernetes, Kafka, Spark"
                    )
                },
            )
            assert jd_res.status_code == 200
            body = jd_res.json()
            assert len(body["jd_warnings"]) >= 1
            assert "Unrealistic JD" in body["jd_warnings"][0]

    asyncio.run(_run())


def test_load_demo_and_simulate_session() -> None:
    async def _run() -> None:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(
            transport=transport, base_url="http://testserver"
        ) as client:
            demo_res = await client.post("/api/screen/load-demo")
            assert demo_res.status_code == 200
            data = demo_res.json()
            assert len(data["candidates"]) == 15
            session_id = data["session_id"]

            sim_res = await client.post(
                f"/api/screen/{session_id}/simulate",
                json={
                    "weights": {
                        "skills": 0.65,
                        "semantic": 0.2,
                        "experience": 0.1,
                        "reranker": 0.05,
                    },
                    "skill_overrides": {"Kubernetes": "ignored"},
                },
            )
            assert sim_res.status_code == 200
            sim_data = sim_res.json()
            assert len(sim_data["candidates"]) == 15
            assert sim_data["candidates"][0]["rank"] == 1

    asyncio.run(_run())
