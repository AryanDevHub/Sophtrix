from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv
from sqlalchemy import (
    JSON,
    Column,
    DateTime,
    Float,
    Integer,
    String,
    Text,
    UniqueConstraint,
    create_engine,
)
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
    if url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+psycopg2://", 1)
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


class CandidateApplicationRecord(Base):
    __tablename__ = "candidate_applications"
    __table_args__ = (
        UniqueConstraint("session_id", "candidate_id", name="uq_session_candidate_app"),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    session_id = Column(String(64), index=True, nullable=False)
    candidate_id = Column(String(128), index=True, nullable=False)
    status = Column(String(32), default="unreviewed", nullable=False)
    recruiter_notes = Column(Text, default="")
    decision_reason = Column(String(512), default="")
    updated_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )


class ReviewHistoryRecord(Base):
    __tablename__ = "review_history"

    id = Column(Integer, primary_key=True, autoincrement=True)
    session_id = Column(String(64), index=True, nullable=False)
    candidate_id = Column(String(128), index=True, nullable=False)
    previous_status = Column(String(32), nullable=False)
    new_status = Column(String(32), nullable=False)
    reviewer = Column(String(128), default="Recruiter")
    note = Column(Text, default="")
    created_at = Column(
        String(64),
        default=lambda: datetime.now(timezone.utc).isoformat(),
    )


class InterviewScheduleRecord(Base):
    __tablename__ = "interview_schedules"
    __table_args__ = (
        UniqueConstraint(
            "session_id", "candidate_id", name="uq_session_candidate_schedule"
        ),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    session_id = Column(String(64), index=True, nullable=False)
    candidate_id = Column(String(128), index=True, nullable=False)
    interview_date = Column(String(16), nullable=False)
    start_time = Column(String(8), nullable=False)
    duration_minutes = Column(Integer, nullable=False)
    timezone = Column(String(64), default="Asia/Kolkata")
    interviewer_name = Column(String(128), default="Hiring Panel")
    interview_round = Column(String(64), default="Technical Screen")
    meeting_link = Column(String(512), default="")
    confirmed_at = Column(String(64), nullable=False)


class UserRecord(Base):
    __tablename__ = "users"

    id = Column(String(64), primary_key=True, index=True)
    name = Column(String(128), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(32), default="recruiter", nullable=False)
    created_at = Column(
        String(64),
        default=lambda: datetime.now(timezone.utc).isoformat(),
    )


def create_user(
    db: Session,
    *,
    user_id: str,
    name: str,
    email: str,
    password_hash: str,
    role: str = "recruiter",
) -> UserRecord:
    record = UserRecord(
        id=user_id,
        name=name.strip(),
        email=email.strip().lower(),
        password_hash=password_hash,
        role=role,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


def get_user_by_email(db: Session, email: str) -> Optional[UserRecord]:
    return (
        db.query(UserRecord)
        .filter(UserRecord.email == email.strip().lower())
        .first()
    )


def get_user_by_id(db: Session, user_id: str) -> Optional[UserRecord]:
    return db.query(UserRecord).filter(UserRecord.id == user_id).first()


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


def _normalize_parsed_resume_dict(raw: Any) -> Dict[str, Any]:
    pr = dict(_ensure_obj(raw, {}))
    pr.setdefault("email", "")
    pr.setdefault("phone", "")
    pr.setdefault("location", "")
    pr.setdefault("profile_links", [])
    pr.setdefault("project_links", [])
    pr.setdefault("sections", {})
    pr.setdefault("extracted_skills", [])
    pr.setdefault("parse_warnings", [])
    return pr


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
                "parsed_resume": _normalize_parsed_resume_dict(c.parsed_resume_json),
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


def get_session_applications_map(
    db: Session, session_id: str
) -> Dict[str, Dict[str, Any]]:
    app_rows = (
        db.query(CandidateApplicationRecord)
        .filter(CandidateApplicationRecord.session_id == session_id)
        .all()
    )
    hist_rows = (
        db.query(ReviewHistoryRecord)
        .filter(ReviewHistoryRecord.session_id == session_id)
        .order_by(ReviewHistoryRecord.id.asc())
        .all()
    )

    history_by_cand: Dict[str, List[Dict[str, Any]]] = {}
    for h in hist_rows:
        history_by_cand.setdefault(h.candidate_id, []).append(
            {
                "id": h.id,
                "previous_status": h.previous_status,
                "new_status": h.new_status,
                "reviewer": h.reviewer,
                "note": h.note or "",
                "created_at": h.created_at,
            }
        )

    result: Dict[str, Dict[str, Any]] = {}
    for app in app_rows:
        result[app.candidate_id] = {
            "status": app.status,
            "recruiter_notes": app.recruiter_notes or "",
            "decision_reason": app.decision_reason or "",
            "updated_at": app.updated_at.isoformat() if app.updated_at else None,
            "review_history": history_by_cand.get(app.candidate_id, []),
        }
    for cid, hist in history_by_cand.items():
        if cid not in result:
            result[cid] = {
                "status": "unreviewed",
                "recruiter_notes": "",
                "decision_reason": "",
                "updated_at": None,
                "review_history": hist,
            }
    return result


def upsert_candidate_application(
    db: Session,
    session_id: str,
    candidate_id: str,
    status: str,
    recruiter_notes: Optional[str] = None,
    decision_reason: Optional[str] = None,
    reviewer: str = "Recruiter",
) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    existing = (
        db.query(CandidateApplicationRecord)
        .filter(
            CandidateApplicationRecord.session_id == session_id,
            CandidateApplicationRecord.candidate_id == candidate_id,
        )
        .first()
    )

    prev_status = existing.status if existing else "unreviewed"
    if existing is None:
        existing = CandidateApplicationRecord(
            session_id=session_id,
            candidate_id=candidate_id,
            status=status,
            recruiter_notes=recruiter_notes or "",
            decision_reason=decision_reason or "",
            updated_at=now,
        )
        db.add(existing)
    else:
        existing.status = status
        if recruiter_notes is not None:
            existing.recruiter_notes = recruiter_notes
        if decision_reason is not None:
            existing.decision_reason = decision_reason
        existing.updated_at = now

    note_parts = [p for p in [decision_reason, recruiter_notes] if p]
    audit_note = " — ".join(note_parts) if note_parts else ""
    db.add(
        ReviewHistoryRecord(
            session_id=session_id,
            candidate_id=candidate_id,
            previous_status=prev_status,
            new_status=status,
            reviewer=reviewer,
            note=audit_note,
            created_at=now.isoformat(),
        )
    )
    db.commit()

    apps_map = get_session_applications_map(db, session_id)
    return apps_map[candidate_id]


def upsert_interview_schedule(
    db: Session,
    session_id: str,
    candidate_id: str,
    schedule: Dict[str, Any],
) -> Dict[str, Any]:
    confirmed_at = datetime.now(timezone.utc).isoformat()
    existing = (
        db.query(InterviewScheduleRecord)
        .filter(
            InterviewScheduleRecord.session_id == session_id,
            InterviewScheduleRecord.candidate_id == candidate_id,
        )
        .first()
    )
    if existing is None:
        existing = InterviewScheduleRecord(
            session_id=session_id,
            candidate_id=candidate_id,
            interview_date=schedule["interview_date"],
            start_time=schedule["start_time"],
            duration_minutes=int(schedule["duration_minutes"]),
            timezone=schedule["timezone"],
            interviewer_name=schedule["interviewer_name"],
            interview_round=schedule["interview_round"],
            meeting_link=schedule.get("meeting_link", ""),
            confirmed_at=confirmed_at,
        )
        db.add(existing)
    else:
        existing.interview_date = schedule["interview_date"]
        existing.start_time = schedule["start_time"]
        existing.duration_minutes = int(schedule["duration_minutes"])
        existing.timezone = schedule["timezone"]
        existing.interviewer_name = schedule["interviewer_name"]
        existing.interview_round = schedule["interview_round"]
        existing.meeting_link = schedule.get("meeting_link", "")
        existing.confirmed_at = confirmed_at

    db.commit()
    return {
        "interview_date": existing.interview_date,
        "start_time": existing.start_time,
        "duration_minutes": existing.duration_minutes,
        "timezone": existing.timezone,
        "interviewer_name": existing.interviewer_name,
        "interview_round": existing.interview_round,
        "meeting_link": existing.meeting_link,
        "confirmed_at": existing.confirmed_at,
    }
