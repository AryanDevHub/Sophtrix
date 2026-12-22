from __future__ import annotations

import asyncio
import os
import sys
import uuid
from pathlib import Path

import httpx

os.environ["DATABASE_URL"] = "sqlite:///./sophtrix.db"

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT_DIR / "backend"
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from backend.app.main import app


def test_auth_register_login_guest_and_me() -> None:
    async def _run() -> None:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(
            transport=transport, base_url="http://testserver"
        ) as client:
            unique_email = f"recruiter-{uuid.uuid4().hex[:8]}@sophtrix.test"

            # 1. Register new user
            reg = await client.post(
                "/api/auth/register",
                json={
                    "name": "Test Recruiter",
                    "email": unique_email,
                    "password": "StrongPassword123",
                },
            )
            assert reg.status_code == 201
            reg_data = reg.json()
            assert reg_data["user"]["email"] == unique_email
            assert reg_data["user"]["is_guest"] is False
            token = reg_data["token"]

            # 2. Duplicate registration returns 409
            dup = await client.post(
                "/api/auth/register",
                json={
                    "name": "Duplicate",
                    "email": unique_email,
                    "password": "StrongPassword123",
                },
            )
            assert dup.status_code == 409

            # 3. Login success & invalid password rejection
            bad_login = await client.post(
                "/api/auth/login",
                json={"email": unique_email, "password": "wrong"},
            )
            assert bad_login.status_code == 401

            good_login = await client.post(
                "/api/auth/login",
                json={"email": unique_email, "password": "StrongPassword123"},
            )
            assert good_login.status_code == 200
            assert good_login.json()["user"]["email"] == unique_email

            # 4. /api/auth/me validates bearer token
            unauth = await client.get("/api/auth/me")
            assert unauth.status_code == 401

            me = await client.get(
                "/api/auth/me",
                headers={"Authorization": f"Bearer {token}"},
            )
            assert me.status_code == 200
            assert me.json()["email"] == unique_email

            # 5. Guest entry issues valid guest token
            guest = await client.post("/api/auth/guest")
            assert guest.status_code == 200
            guest_data = guest.json()
            assert guest_data["user"]["is_guest"] is True
            guest_me = await client.get(
                "/api/auth/me",
                headers={"Authorization": f"Bearer {guest_data['token']}"},
            )
            assert guest_me.status_code == 200
            assert guest_me.json()["role"] == "guest"

    asyncio.run(_run())
