from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv
from sqlalchemy import JSON, Column, DateTime, Float, Integer, String, create_engine
from sqlalchemy.orm import Session, declarative_base, sessionmaker

BACKEND_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BACKEND_DIR / ".env")
load_dotenv()


def _resolve_database_url(database_url: Optional[str] = None) -> str:
    url = (
        database_url
        or os.getenv("DATABASE_URL")
        or "sqlite:///./sophtrix.db"
    ).strip()
    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql://", 1)
    return url


DATABASE_URL = _resolve_database_url()

Base = declarative_base()


class ScreeningSessionRecord(Base):
    __tablename__ = "screening_sessions"

    id = Column(String(64), primary_key=True, index=True)
    role_title = Column(String(255), default="")
    parsed_jd_json = Column(JSON, nullable=False)
    weights_json = Column(JSON, nullable=False)
    audit_log_json = Column(JSON, default=list)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


class CandidateRecord(Base):
    __tablename__ = "candidates"

    id = Column(Integer, primary_key=True, autoincrement=True)
    session_id = Column(String(64), index=True, nullable=False)
    candidate_id = Column(String(128), index=True, nullable=False)
    candidate_name = Column(String(255), default="")
    file_name = Column(String(255), default="")
    total_experience_years = Column(Float, default=0.0)
    experience_confidence = Column(String(32), default="Low")
    parsed_resume_json = Column(JSON, nullable=False)
    cached_components_json = Column(JSON, nullable=False)


def get_engine(database_url: Optional[str] = None):
    url = _resolve_database_url(database_url)
    if url.startswith("sqlite"):
        return create_engine(
            url,
            connect_args={"check_same_thread": False},
        )
    return create_engine(
        url,
        pool_pre_ping=True,
        pool_recycle=300,
    )


def init_db(database_url: Optional[str] = None):
    eng = get_engine(database_url)
    Base.metadata.create_all(bind=eng)
    return eng, sessionmaker(autocommit=False, autoflush=False, bind=eng)


engine, SessionLocal = init_db(DATABASE_URL)


def _ensure_obj(value: Any, default: Any) -> Any:
    if value is None:
        return default
    if isinstance(value, str):
        return json.loads(value)
    return value


def save_screening_session(
    db: Session,
    session_id: str,
    role_title: str,
    parsed_jd_dict: Dict[str, Any],
    weights_dict: Dict[str, Any],
    candidates_payload: List[Dict[str, Any]],
) -> None:
    audit_entry = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "event": "session_created",
        "candidate_count": len(candidates_payload),
        "weights": weights_dict,
    }
    session_row = ScreeningSessionRecord(
        id=session_id,
        role_title=role_title,
        parsed_jd_json=parsed_jd_dict,
        weights_json=weights_dict,
        audit_log_json=[audit_entry],
    )
    db.merge(session_row)
    db.query(CandidateRecord).filter(CandidateRecord.session_id == session_id).delete()

    for item in candidates_payload:
        db.add(
            CandidateRecord(
                session_id=session_id,
                candidate_id=item["candidate_id"],
                candidate_name=item["candidate_name"],
                file_name=item["file_name"],
                total_experience_years=item["total_experience_years"],
                experience_confidence=item["experience_confidence"],
                parsed_resume_json=item["parsed_resume"],
                cached_components_json=item["cached_components"],
            )
        )
    db.commit()


def load_screening_session(
    db: Session, session_id: str
) -> Optional[Dict[str, Any]]:
    row = (
        db.query(ScreeningSessionRecord)
        .filter(ScreeningSessionRecord.id == session_id)
        .first()
    )
    if not row:
        return None
    cand_rows = (
        db.query(CandidateRecord)
        .filter(CandidateRecord.session_id == session_id)
        .order_by(CandidateRecord.id.asc())
        .all()
    )
    return {
        "session_id": row.id,
        "role_title": row.role_title,
        "parsed_jd": _ensure_obj(row.parsed_jd_json, {}),
        "weights": _ensure_obj(row.weights_json, {}),
        "audit_log": _ensure_obj(row.audit_log_json, []),
        "candidates": [
            {
                "candidate_id": c.candidate_id,
                "candidate_name": c.candidate_name,
                "file_name": c.file_name,
                "total_experience_years": c.total_experience_years,
                "experience_confidence": c.experience_confidence,
                "parsed_resume": _ensure_obj(c.parsed_resume_json, {}),
                "cached_components": _ensure_obj(c.cached_components_json, {}),
            }
            for c in cand_rows
        ],
    }


def list_screening_sessions(db: Session, limit: int = 20) -> List[Dict[str, Any]]:
    rows = (
        db.query(ScreeningSessionRecord)
        .order_by(ScreeningSessionRecord.created_at.desc())
        .limit(limit)
        .all()
    )
    results: List[Dict[str, Any]] = []
    for row in rows:
        cand_count = (
            db.query(CandidateRecord)
            .filter(CandidateRecord.session_id == row.id)
            .count()
        )
        results.append(
            {
                "session_id": row.id,
                "role_title": row.role_title,
                "candidate_count": cand_count,
                "created_at": row.created_at.isoformat() if row.created_at else None,
            }
        )
    return results


def load_latest_screening_session(db: Session) -> Optional[Dict[str, Any]]:
    row = (
        db.query(ScreeningSessionRecord)
        .order_by(ScreeningSessionRecord.created_at.desc())
        .first()
    )
    if not row:
        return None
    return load_screening_session(db, row.id)


def append_audit_event(
    db: Session, session_id: str, event_name: str, details: Dict[str, Any]
) -> None:
    row = (
        db.query(ScreeningSessionRecord)
        .filter(ScreeningSessionRecord.id == session_id)
        .first()
    )
    if not row:
        return
    log = list(_ensure_obj(row.audit_log_json, []))
    log.append(
        {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "event": event_name,
            "details": details,
        }
    )
    row.audit_log_json = log
    db.commit()
