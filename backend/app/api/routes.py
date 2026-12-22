from __future__ import annotations

import csv
import io
import json
import tempfile
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Literal, Optional

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Query, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.auth.security import (
    create_access_token,
    hash_password,
    verify_access_token,
    verify_password,
)
from app.copilot.sophtrix_copilot import (
    CopilotIntent,
    EngineMode,
    answer_copilot_question,
)
from app.database.db import (
    SessionLocal,
    append_audit_event,
    create_user,
    get_session_applications_map,
    get_user_by_email,
    list_screening_sessions,
    load_latest_screening_session,
    load_screening_session,
    save_screening_session,
    upsert_candidate_application,
    upsert_interview_schedule,
)
from app.evaluation.eval_lab import run_evaluation
from app.evidence.evidence_engine import SkillTaxonomy, evaluate_candidate_evidence
from app.extraction.section_extractor import (
    parse_job_description,
    parse_resume_sections,
)
from app.matching.reranker import compute_reranker_score
from app.matching.semantic_engine import compute_semantic_match, get_embedding_model
from app.models.schemas import (
    CandidateScoreBreakdown,
    EvidenceStrength,
    InterviewConfirmRequest,
    InterviewConfirmResponse,
    InterviewDraftResponse,
    InterviewPrepBrief,
    InterviewScheduleInput,
    JDRequirement,
    ParsedJD,
    ParsedResume,
    ResumeEvidenceItem,
    ScoringWeights,
    SectionType,
)
from app.parsers.document_parser import extract_text_from_file
from app.ranking.hybrid_ranker import (
    CachedCandidateComponents,
    compute_experience_score,
    rank_candidates,
    simulate_what_if,
)

ROOT_DIR = Path(__file__).resolve().parents[3]
DEMO_JD_PATH = ROOT_DIR / "datasets" / "benchmark" / "sample_jd.txt"
DEMO_RESUMES_DIR = ROOT_DIR / "datasets" / "synthetic_resumes"

router = APIRouter(prefix="/api", tags=["sophtrix"])


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


class JDAnalyzeResponse(BaseModel):
    parsed_jd: ParsedJD
    jd_warnings: List[str] = Field(default_factory=list)


class CounterfactualDeltaResponse(BaseModel):
    skill: str
    score_delta: float
    new_final_score: float
    new_rank: int


PipelineStatus = Literal[
    "unreviewed",
    "shortlisted",
    "on_hold",
    "rejected",
    "interview_scheduled",
]


class ReviewHistoryItem(BaseModel):
    id: Optional[int] = None
    previous_status: str
    new_status: str
    reviewer: str = "Recruiter"
    note: str = ""
    created_at: str


class PipelineStatusUpdateRequest(BaseModel):
    status: PipelineStatus
    recruiter_notes: Optional[str] = None
    decision_reason: Optional[str] = None
    reviewer: str = "Recruiter"


class PipelineStatusResponse(BaseModel):
    session_id: str
    candidate_id: str
    status: PipelineStatus = "unreviewed"
    recruiter_notes: str = ""
    decision_reason: str = ""
    updated_at: Optional[str] = None
    review_history: List[ReviewHistoryItem] = Field(default_factory=list)


class CandidateEvaluationResponse(CandidateScoreBreakdown):
    rank: int = 1
    total_experience_years: float = 0.0
    experience_confidence: str = "Low"
    extracted_skills: List[str] = Field(default_factory=list)
    claimed_skills: List[str] = Field(default_factory=list)
    sections: Dict[str, List[str]] = Field(default_factory=dict)
    email: str = ""
    phone: str = ""
    location: str = ""
    profile_links: List[Dict[str, str]] = Field(default_factory=list)
    project_links: List[Dict[str, str]] = Field(default_factory=list)
    counterfactual_deltas: List[CounterfactualDeltaResponse] = Field(default_factory=list)
    status: PipelineStatus = "unreviewed"
    recruiter_notes: str = ""
    decision_reason: str = ""
    updated_at: Optional[str] = None
    review_history: List[ReviewHistoryItem] = Field(default_factory=list)


class ScreeningSessionResponse(BaseModel):
    session_id: str
    parsed_jd: ParsedJD
    weights: ScoringWeights
    jd_warnings: List[str] = Field(default_factory=list)
    candidates: List[CandidateEvaluationResponse] = Field(default_factory=list)


class CandidateHumanEdit(BaseModel):
    total_experience_years: Optional[float] = Field(default=None, ge=0.0)
    added_skills: Optional[List[str]] = None


class SimulateRequest(BaseModel):
    weights: Optional[ScoringWeights] = None
    skill_overrides: Optional[Dict[str, Literal["mandatory", "preferred", "ignored"]]] = None
    candidate_overrides: Optional[Dict[str, CandidateHumanEdit]] = None


def _detect_jd_warnings(parsed_jd: ParsedJD) -> List[str]:
    warnings: List[str] = []
    total_skills = len(parsed_jd.required_skills) + len(parsed_jd.preferred_skills)
    if parsed_jd.min_experience_years <= 2.0 and len(parsed_jd.required_skills) > 10:
        warnings.append(
            f"Unrealistic JD: {len(parsed_jd.required_skills)} mandatory skills requested "
            f"for <= {parsed_jd.min_experience_years:g} years of experience."
        )
    elif parsed_jd.min_experience_years <= 2.0 and total_skills > 12:
        warnings.append(
            f"Broad stack warning: {total_skills} total skills requested for an early-career "
            f"role ({parsed_jd.min_experience_years:g} yrs)."
        )
    if not parsed_jd.requirements:
        warnings.append("No structured skill requirements detected in job description.")
    return warnings


def _serialize_cached_component(c: CachedCandidateComponents) -> Dict[str, Any]:
    return {
        "candidate_id": c.candidate_id,
        "candidate_name": c.candidate_name,
        "file_name": c.file_name,
        "skill_score": c.skill_score,
        "semantic_score": c.semantic_score,
        "experience_score": c.experience_score,
        "reranker_score": c.reranker_score,
        "evidence_coverage_score": c.evidence_coverage_score,
        "evidence_items": [item.model_dump(mode="json") for item in c.evidence_items],
        "interview_questions": c.interview_questions,
        "parse_warnings": c.parse_warnings,
    }


def _deserialize_cached_component(data: Dict[str, Any]) -> CachedCandidateComponents:
    return CachedCandidateComponents(
        candidate_id=data["candidate_id"],
        candidate_name=data["candidate_name"],
        file_name=data["file_name"],
        skill_score=float(data["skill_score"]),
        semantic_score=float(data["semantic_score"]),
        experience_score=float(data["experience_score"]),
        reranker_score=float(data["reranker_score"]),
        evidence_coverage_score=float(data["evidence_coverage_score"]),
        evidence_items=[
            ResumeEvidenceItem.model_validate(item)
            for item in data.get("evidence_items", [])
        ],
        interview_questions=list(data.get("interview_questions", [])),
        parse_warnings=list(data.get("parse_warnings", [])),
    )


def _evaluate_and_save_session(
    db: Session,
    parsed_jd: ParsedJD,
    resume_paths: List[tuple[str, Path]],
    weights: ScoringWeights,
) -> ScreeningSessionResponse:
    taxonomy = SkillTaxonomy()
    embedder = get_embedding_model()
    reranker_enabled = weights.reranker > 0.0
    jd_summary = "\n".join(
        ([parsed_jd.role_title] if parsed_jd.role_title else [])
        + parsed_jd.responsibilities
    ).strip() or parsed_jd.raw_text

    cached_list: List[CachedCandidateComponents] = []
    parsed_resumes_map: Dict[str, ParsedResume] = {}
    db_payload: List[Dict[str, Any]] = []

    for orig_name, file_path in resume_paths:
        raw_text, doc_warnings = extract_text_from_file(file_path)
        candidate_id = Path(orig_name).stem
        parsed = parse_resume_sections(
            candidate_id=candidate_id,
            file_name=orig_name,
            raw_text=raw_text,
        )
        parsed.parse_warnings = list(dict.fromkeys(doc_warnings + parsed.parse_warnings))
        parsed_resumes_map[candidate_id] = parsed

        ev = evaluate_candidate_evidence(parsed_jd, parsed, taxonomy=taxonomy)
        sem = compute_semantic_match(parsed_jd, parsed, model=embedder)
        exp_score = compute_experience_score(
            parsed.total_experience_years, parsed_jd.min_experience_years
        )
        cand_exp_summary = "\n".join(
            parsed.sections.get(SectionType.experience, [])
            + parsed.sections.get(SectionType.projects, [])
        ).strip() or parsed.raw_text
        rerank_score = compute_reranker_score(
            jd_summary, cand_exp_summary, enabled=reranker_enabled
        )

        cached = CachedCandidateComponents(
            candidate_id=parsed.candidate_id,
            candidate_name=parsed.candidate_name or orig_name,
            file_name=orig_name,
            skill_score=ev.skill_score,
            semantic_score=sem.semantic_score,
            experience_score=exp_score,
            reranker_score=rerank_score,
            evidence_coverage_score=ev.evidence_coverage_score,
            evidence_items=ev.evidence_items,
            interview_questions=ev.interview_questions,
            parse_warnings=parsed.parse_warnings,
        )
        cached_list.append(cached)
        db_payload.append(
            {
                "candidate_id": parsed.candidate_id,
                "candidate_name": cached.candidate_name,
                "file_name": orig_name,
                "total_experience_years": parsed.total_experience_years,
                "experience_confidence": parsed.experience_confidence,
                "parsed_resume": parsed.model_dump(mode="json"),
                "cached_components": _serialize_cached_component(cached),
            }
        )

    session_id = str(uuid.uuid4())[:12]
    save_screening_session(
        db=db,
        session_id=session_id,
        role_title=parsed_jd.role_title,
        parsed_jd_dict=parsed_jd.model_dump(mode="json"),
        weights_dict=weights.model_dump(mode="json"),
        candidates_payload=db_payload,
    )

    breakdowns = rank_candidates(cached_list, weights=weights)
    what_if_rows = simulate_what_if(
        cached_list, parsed_jd.requirements, weights=weights, compute_counterfactuals=True
    )
    cf_map = {row.candidate_id: row.counterfactual_deltas for row in what_if_rows}

    responses: List[CandidateEvaluationResponse] = []
    for idx, b in enumerate(breakdowns, start=1):
        pr = parsed_resumes_map[b.candidate_id]
        responses.append(
            CandidateEvaluationResponse(
                **b.model_dump(),
                rank=idx,
                total_experience_years=pr.total_experience_years,
                experience_confidence=pr.experience_confidence,
                extracted_skills=pr.extracted_skills,
                claimed_skills=list(pr.extracted_skills),
                sections={
                    sec.value: list(lines) for sec, lines in pr.sections.items()
                },
                email=pr.email,
                phone=pr.phone,
                location=pr.location,
                profile_links=list(pr.profile_links),
                project_links=list(pr.project_links),
                counterfactual_deltas=[
                    CounterfactualDeltaResponse(
                        skill=d.skill,
                        score_delta=d.score_delta,
                        new_final_score=d.new_final_score,
                        new_rank=d.new_rank,
                    )
                    for d in cf_map.get(b.candidate_id, [])
                ],
            )
        )

    return ScreeningSessionResponse(
        session_id=session_id,
        parsed_jd=parsed_jd,
        weights=weights,
        jd_warnings=_detect_jd_warnings(parsed_jd),
        candidates=responses,
    )


@router.post("/jd/analyze", response_model=JDAnalyzeResponse)
async def analyze_jd(
    jd_text: Optional[str] = Form(default=None),
    file: Optional[UploadFile] = File(default=None),
) -> JDAnalyzeResponse:
    raw_text = (jd_text or "").strip()
    warnings: List[str] = []

    if file is not None:
        suffix = Path(file.filename or "jd.txt").suffix.lower()
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(await file.read())
            tmp_path = Path(tmp.name)
        try:
            extracted, doc_warnings = extract_text_from_file(tmp_path)
            raw_text = extracted
            warnings.extend(doc_warnings)
        finally:
            tmp_path.unlink(missing_ok=True)

    if not raw_text:
        raise HTTPException(status_code=400, detail="Provide either jd_text or a valid JD file.")

    parsed_jd = parse_job_description(raw_text)
    warnings.extend(_detect_jd_warnings(parsed_jd))
    return JDAnalyzeResponse(parsed_jd=parsed_jd, jd_warnings=warnings)


@router.post("/screen/batch", response_model=ScreeningSessionResponse)
async def screen_batch(
    jd_json: Optional[str] = Form(default=None),
    jd_text: Optional[str] = Form(default=None),
    weights_json: Optional[str] = Form(default=None),
    files: List[UploadFile] = File(...),
    db: Session = Depends(get_db),
) -> ScreeningSessionResponse:
    if not files:
        raise HTTPException(status_code=400, detail="Upload at least one resume file.")

    if jd_json:
        parsed_jd = ParsedJD.model_validate_json(jd_json)
    elif jd_text:
        parsed_jd = parse_job_description(jd_text)
    else:
        raise HTTPException(status_code=400, detail="Provide jd_json or jd_text.")

    weights = (
        ScoringWeights.model_validate_json(weights_json)
        if weights_json
        else ScoringWeights()
    )

    temp_paths: List[tuple[str, Path]] = []
    try:
        for upload in files:
            orig_name = upload.filename or "resume.pdf"
            suffix = Path(orig_name).suffix.lower()
            with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
                tmp.write(await upload.read())
                temp_paths.append((orig_name, Path(tmp.name)))

        return _evaluate_and_save_session(db, parsed_jd, temp_paths, weights)
    finally:
        for _, p in temp_paths:
            p.unlink(missing_ok=True)


@router.post("/screen/load-demo", response_model=ScreeningSessionResponse)
def load_demo_session(db: Session = Depends(get_db)) -> ScreeningSessionResponse:
    if not DEMO_JD_PATH.exists() or not DEMO_RESUMES_DIR.exists():
        raise HTTPException(
            status_code=404,
            detail="Synthetic benchmark dataset not found. Run datasets/generate_synthetic.py first.",
        )

    jd_text = DEMO_JD_PATH.read_text(encoding="utf-8")
    parsed_jd = parse_job_description(jd_text)
    resume_files = sorted(
        [
            (p.name, p)
            for p in DEMO_RESUMES_DIR.iterdir()
            if p.suffix.lower() in {".pdf", ".docx"}
        ],
        key=lambda item: item[0],
    )
    return _evaluate_and_save_session(db, parsed_jd, resume_files, ScoringWeights())


@router.post("/screen/{session_id}/simulate", response_model=ScreeningSessionResponse)
def simulate_session(
    session_id: str,
    payload: SimulateRequest,
    db: Session = Depends(get_db),
) -> ScreeningSessionResponse:
    session_data = load_screening_session(db, session_id)
    if session_data is None:
        raise HTTPException(status_code=404, detail=f"Session '{session_id}' not found.")

    parsed_jd = ParsedJD.model_validate(session_data["parsed_jd"])
    active_weights = payload.weights or ScoringWeights.model_validate(session_data["weights"])

    cached_list: List[CachedCandidateComponents] = []
    exp_years_map: Dict[str, float] = {}
    exp_conf_map: Dict[str, str] = {}
    skills_map: Dict[str, List[str]] = {}
    sections_map: Dict[str, Dict[str, List[str]]] = {}
    contact_map: Dict[str, Dict[str, Any]] = {}

    overrides = payload.candidate_overrides or {}

    for c_row in session_data["candidates"]:
        cid = c_row["candidate_id"]
        cached = _deserialize_cached_component(c_row["cached_components"])
        parsed_resume = ParsedResume.model_validate(c_row["parsed_resume"])
        years = float(c_row["total_experience_years"])

        if cid in overrides:
            edit = overrides[cid]
            if edit.total_experience_years is not None:
                years = float(edit.total_experience_years)
                cached.experience_score = compute_experience_score(
                    years, parsed_jd.min_experience_years
                )
            if edit.added_skills:
                added_lower = {s.strip().lower() for s in edit.added_skills if s.strip()}
                updated_items = []
                for item in cached.evidence_items:
                    if item.requirement.lower() in added_lower:
                        updated_items.append(
                            item.model_copy(
                                update={
                                    "strength": EvidenceStrength.demonstrated,
                                    "score": 1.0,
                                    "rationale": "Human-in-the-loop verified skill.",
                                }
                            )
                        )
                    else:
                        updated_items.append(item)
                cached.evidence_items = updated_items

        cached_list.append(cached)
        exp_years_map[cid] = years
        exp_conf_map[cid] = c_row["experience_confidence"]
        skills_map[cid] = parsed_resume.extracted_skills
        sections_map[cid] = {
            sec.value: list(lines) for sec, lines in parsed_resume.sections.items()
        }
        contact_map[cid] = {
            "email": parsed_resume.email,
            "phone": parsed_resume.phone,
            "location": parsed_resume.location,
            "profile_links": list(parsed_resume.profile_links),
            "project_links": list(parsed_resume.project_links),
        }

    # Apply skill overrides and weight changes instantaneously
    what_if_rows = simulate_what_if(
        cached_list,
        parsed_jd.requirements,
        weights=active_weights,
        skill_overrides=payload.skill_overrides,
        compute_counterfactuals=True,
    )
    updated_skill_map = {row.candidate_id: row.skill_score for row in what_if_rows}
    cf_map = {row.candidate_id: row.counterfactual_deltas for row in what_if_rows}

    for cached in cached_list:
        cached.skill_score = updated_skill_map[cached.candidate_id]

    breakdowns = rank_candidates(cached_list, weights=active_weights)

    append_audit_event(
        db,
        session_id,
        "simulate_what_if",
        {
            "weights": active_weights.model_dump(mode="json"),
            "skill_overrides": payload.skill_overrides or {},
        },
    )

    apps_map = get_session_applications_map(db, session_id)
    responses: List[CandidateEvaluationResponse] = []
    for idx, b in enumerate(breakdowns, start=1):
        cid = b.candidate_id
        app_state = apps_map.get(cid, {})
        responses.append(
            CandidateEvaluationResponse(
                **b.model_dump(),
                rank=idx,
                total_experience_years=exp_years_map[cid],
                experience_confidence=exp_conf_map[cid],
                extracted_skills=skills_map[cid],
                claimed_skills=list(skills_map[cid]),
                sections=sections_map.get(cid, {}),
                email=contact_map.get(cid, {}).get("email", ""),
                phone=contact_map.get(cid, {}).get("phone", ""),
                location=contact_map.get(cid, {}).get("location", ""),
                profile_links=contact_map.get(cid, {}).get("profile_links", []),
                project_links=contact_map.get(cid, {}).get("project_links", []),
                counterfactual_deltas=[
                    CounterfactualDeltaResponse(
                        skill=d.skill,
                        score_delta=d.score_delta,
                        new_final_score=d.new_final_score,
                        new_rank=d.new_rank,
                    )
                    for d in cf_map.get(cid, [])
                ],
                status=app_state.get("status", "unreviewed"),
                recruiter_notes=app_state.get("recruiter_notes", ""),
                decision_reason=app_state.get("decision_reason", ""),
                updated_at=app_state.get("updated_at"),
                review_history=[
                    ReviewHistoryItem.model_validate(h)
                    for h in app_state.get("review_history", [])
                ],
            )
        )

    return ScreeningSessionResponse(
        session_id=session_id,
        parsed_jd=parsed_jd,
        weights=active_weights,
        jd_warnings=_detect_jd_warnings(parsed_jd),
        candidates=responses,
    )


@router.patch(
    "/screen/{session_id}/candidates/{candidate_id}/status",
    response_model=PipelineStatusResponse,
)
def update_candidate_pipeline_status(
    session_id: str,
    candidate_id: str,
    payload: PipelineStatusUpdateRequest,
    db: Session = Depends(get_db),
) -> PipelineStatusResponse:
    session_data = load_screening_session(db, session_id)
    if session_data is None:
        raise HTTPException(status_code=404, detail=f"Session '{session_id}' not found.")

    known_ids = {c["candidate_id"] for c in session_data["candidates"]}
    if candidate_id not in known_ids:
        raise HTTPException(
            status_code=404,
            detail=f"Candidate '{candidate_id}' not found in session '{session_id}'.",
        )

    updated = upsert_candidate_application(
        db=db,
        session_id=session_id,
        candidate_id=candidate_id,
        status=payload.status,
        recruiter_notes=payload.recruiter_notes,
        decision_reason=payload.decision_reason,
        reviewer=payload.reviewer,
    )
    return PipelineStatusResponse(
        session_id=session_id,
        candidate_id=candidate_id,
        status=updated["status"],
        recruiter_notes=updated["recruiter_notes"],
        decision_reason=updated["decision_reason"],
        updated_at=updated["updated_at"],
        review_history=[
            ReviewHistoryItem.model_validate(h)
            for h in updated.get("review_history", [])
        ],
    )


@router.get("/screen/{session_id}/export-shortlist")
def export_shortlist_csv(
    session_id: str,
    blind: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    session_data = load_screening_session(db, session_id)
    if session_data is None:
        raise HTTPException(status_code=404, detail=f"Session '{session_id}' not found.")

    sim = simulate_session(session_id=session_id, payload=SimulateRequest(), db=db)

    sorted_ids = sorted(c.candidate_id for c in sim.candidates)
    anon_lookup = {
        cid: f"Candidate #{str(idx + 1).padStart(2, '0')}"
        if False
        else f"Candidate #{idx + 1:02d}"
        for idx, cid in enumerate(sorted_ids)
    }

    shortlisted = [
        c
        for c in sim.candidates
        if c.status in ("shortlisted", "interview_scheduled")
    ]

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "Rank",
            "Candidate",
            "Experience (yrs)",
            "Final Score (%)",
            "Evidence Coverage (%)",
            "Top Verified Skills",
            "Status",
            "Decision Reason",
            "Recruiter Notes",
        ]
    )

    for c in shortlisted:
        name = anon_lookup[c.candidate_id] if blind else (c.candidate_name or c.file_name)
        verified = [
            item.requirement
            for item in c.evidence_items
            if item.score >= 0.99 or (item.transfer_note and item.score > 0)
        ][:5]
        writer.writerow(
            [
                c.rank,
                name,
                f"{c.total_experience_years:.1f}",
                f"{c.final_score:.1f}",
                f"{c.evidence_coverage_score:.0f}",
                ", ".join(verified),
                c.status,
                c.decision_reason,
                c.recruiter_notes,
            ]
        )

    output.seek(0)
    headers = {
        "Content-Disposition": f'attachment; filename="sophtrix_shortlist_{session_id}.csv"'
    }
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers=headers,
    )


def _escape_ics_text(value: str) -> str:
    return (
        value.replace("\\", "\\\\")
        .replace(";", "\\;")
        .replace(",", "\\,")
        .replace("\r\n", "\\n")
        .replace("\n", "\\n")
    )


def _build_prep_brief(
    candidate: CandidateEvaluationResponse,
) -> InterviewPrepBrief:
    demonstrated_strengths = [
        {
            "skill": item.requirement,
            "snippet": item.snippet,
            "section": item.section.value,
        }
        for item in candidate.evidence_items
        if item.score >= 0.99
    ]

    focus_areas: List[str] = []
    for item in candidate.evidence_items:
        if item.score == 0.0:
            focus_areas.append(
                f"Missing requirement: {item.requirement} — probe hands-on depth."
            )
        elif item.transfer_note and item.score > 0.0:
            focus_areas.append(
                f"Transferable skill ({item.requirement}): {item.transfer_note}"
            )

    return InterviewPrepBrief(
        demonstrated_strengths=demonstrated_strengths,
        focus_areas=focus_areas,
        interview_questions=list(candidate.interview_questions),
    )


@router.post(
    "/screen/{session_id}/candidates/{candidate_id}/invite/draft",
    response_model=InterviewDraftResponse,
)
def draft_interview_invite(
    session_id: str,
    candidate_id: str,
    blind: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> InterviewDraftResponse:
    session_data = load_screening_session(db, session_id)
    if session_data is None:
        raise HTTPException(status_code=404, detail=f"Session '{session_id}' not found.")

    sim = simulate_session(session_id=session_id, payload=SimulateRequest(), db=db)
    candidate = next(
        (c for c in sim.candidates if c.candidate_id == candidate_id), None
    )
    if candidate is None:
        raise HTTPException(
            status_code=404,
            detail=f"Candidate '{candidate_id}' not found in session '{session_id}'.",
        )

    sorted_ids = sorted(c.candidate_id for c in sim.candidates)
    anon_lookup = {
        cid: f"Candidate #{idx + 1:02d}" for idx, cid in enumerate(sorted_ids)
    }
    display_name = (
        anon_lookup[candidate_id]
        if blind
        else (candidate.candidate_name or candidate.file_name)
    )
    role_title = sim.parsed_jd.role_title or "Engineering Role"
    prep_brief = _build_prep_brief(candidate)

    top_skills = [s["skill"] for s in prep_brief.demonstrated_strengths[:3]]
    skills_phrase = (
        f"particularly your experience with {', '.join(top_skills)}"
        if top_skills
        else "your background and project experience"
    )

    suggested = InterviewScheduleInput(
        interview_date="2026-12-18",
        start_time="11:00",
        duration_minutes=45,
        timezone="Asia/Kolkata",
        interviewer_name="Hiring Panel",
        interview_round="Technical Screen",
        meeting_link="https://meet.google.com/sophtrix-interview",
    )

    email_subject = f"Interview Invitation: {role_title} ({suggested.interview_round})"
    email_body = (
        f"Hi {display_name},\n\n"
        f"Thank you for applying for the {role_title} position. "
        f"We were impressed by {skills_phrase} and would like to invite you to a "
        f"{suggested.duration_minutes}-minute {suggested.interview_round}.\n\n"
        f"Proposed Schedule:\n"
        f"- Date: {suggested.interview_date}\n"
        f"- Time: {suggested.start_time} ({suggested.timezone})\n"
        f"- Interviewer: {suggested.interviewer_name}\n"
        f"- Meeting Link: {suggested.meeting_link}\n\n"
        f"Please let us know if this slot works for you.\n\n"
        f"Best regards,\n"
        f"Recruiting Team"
    )

    return InterviewDraftResponse(
        session_id=session_id,
        candidate_id=candidate_id,
        candidate_name=display_name,
        email_subject=email_subject,
        email_body=email_body,
        prep_brief=prep_brief,
        suggested_schedule=suggested,
    )


@router.post(
    "/screen/{session_id}/candidates/{candidate_id}/invite/confirm",
    response_model=InterviewConfirmResponse,
)
def confirm_interview_invite(
    session_id: str,
    candidate_id: str,
    payload: InterviewConfirmRequest,
    db: Session = Depends(get_db),
) -> InterviewConfirmResponse:
    session_data = load_screening_session(db, session_id)
    if session_data is None:
        raise HTTPException(status_code=404, detail=f"Session '{session_id}' not found.")

    sim = simulate_session(session_id=session_id, payload=SimulateRequest(), db=db)
    candidate = next(
        (c for c in sim.candidates if c.candidate_id == candidate_id), None
    )
    if candidate is None:
        raise HTTPException(
            status_code=404,
            detail=f"Candidate '{candidate_id}' not found in session '{session_id}'.",
        )

    schedule_dict = {
        "interview_date": payload.interview_date,
        "start_time": payload.start_time,
        "duration_minutes": payload.duration_minutes,
        "timezone": payload.timezone,
        "interviewer_name": payload.interviewer_name,
        "interview_round": payload.interview_round,
        "meeting_link": payload.meeting_link,
    }
    saved_schedule = upsert_interview_schedule(
        db=db,
        session_id=session_id,
        candidate_id=candidate_id,
        schedule=schedule_dict,
    )

    updated_app = upsert_candidate_application(
        db=db,
        session_id=session_id,
        candidate_id=candidate_id,
        status="interview_scheduled",
        decision_reason=(
            f"Scheduled {payload.interview_round} on {payload.interview_date} "
            f"at {payload.start_time} ({payload.timezone})"
        ),
        reviewer=payload.reviewer,
    )

    # Build RFC 5545 .ics calendar invite
    start_dt = datetime.strptime(
        f"{payload.interview_date} {payload.start_time}", "%Y-%m-%d %H:%M"
    )
    end_dt = start_dt + timedelta(minutes=int(payload.duration_minutes))
    dtstamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    dtstart_str = start_dt.strftime("%Y%m%dT%H%M%S")
    dtend_str = end_dt.strftime("%Y%m%dT%H%M%S")
    uid = f"sophtrix-{session_id}-{candidate_id}@sophtrix.local"

    prep_brief = _build_prep_brief(candidate)
    role_title = sim.parsed_jd.role_title or "Engineering Role"
    cand_label = candidate.candidate_name or candidate.file_name
    summary = f"{payload.interview_round}: {cand_label} - {role_title}"

    desc_lines = [
        f"Interviewer: {payload.interviewer_name}",
        f"Round: {payload.interview_round}",
        f"Meeting Link: {payload.meeting_link}",
        f"Match Score: {candidate.final_score:.1f}% (Evidence Coverage: {candidate.evidence_coverage_score:.0f}%)",
    ]
    if prep_brief.demonstrated_strengths:
        desc_lines.append(
            "Demonstrated Strengths: "
            + ", ".join(s["skill"] for s in prep_brief.demonstrated_strengths[:5])
        )
    if prep_brief.focus_areas:
        desc_lines.append("Focus Areas: " + " | ".join(prep_brief.focus_areas[:3]))
    if prep_brief.interview_questions:
        desc_lines.append("Top Prompt: " + prep_brief.interview_questions[0])

    ics_lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Sophtrix//Evidence-Grounded Recruiting//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:REQUEST",
        "BEGIN:VEVENT",
        f"UID:{uid}",
        f"DTSTAMP:{dtstamp}",
        f"DTSTART;TZID={payload.timezone}:{dtstart_str}",
        f"DTEND;TZID={payload.timezone}:{dtend_str}",
        f"SUMMARY:{_escape_ics_text(summary)}",
        f"LOCATION:{_escape_ics_text(payload.meeting_link)}",
        f"DESCRIPTION:{_escape_ics_text(chr(10).join(desc_lines))}",
        "STATUS:CONFIRMED",
        "END:VEVENT",
        "END:VCALENDAR",
    ]
    ics_content = "\r\n".join(ics_lines) + "\r\n"

    return InterviewConfirmResponse(
        session_id=session_id,
        candidate_id=candidate_id,
        status=updated_app["status"],
        schedule=InterviewScheduleInput(
            interview_date=saved_schedule["interview_date"],
            start_time=saved_schedule["start_time"],
            duration_minutes=saved_schedule["duration_minutes"],
            timezone=saved_schedule["timezone"],
            interviewer_name=saved_schedule["interviewer_name"],
            interview_round=saved_schedule["interview_round"],
            meeting_link=saved_schedule["meeting_link"],
        ),
        confirmed_at=saved_schedule["confirmed_at"],
        ics_content=ics_content,
        ics_filename=f"sophtrix_interview_{candidate_id}.ics",
        review_history=updated_app.get("review_history", []),
    )


class CopilotAskRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=1000)
    blind_mode: bool = False
    weights: Optional[ScoringWeights] = None
    skill_overrides: Optional[
        Dict[str, Literal["mandatory", "preferred", "ignored"]]
    ] = None
    allow_external_llm: bool = True


class CopilotCitationResponse(BaseModel):
    candidate_id: str
    candidate_name: str
    snippet: str
    section: str
    strength_label: str
    score: float


class CopilotScoreComparisonResponse(BaseModel):
    candidate_id: str
    candidate_name: str
    rank: int
    final_score: float
    skills_score: float
    semantic_score: float
    experience_score: float
    reranker_score: float
    evidence_coverage_score: float
    missing_mandatory: List[str] = Field(default_factory=list)


class CopilotAskResponse(BaseModel):
    intent: CopilotIntent
    engine_mode: EngineMode
    answer: str
    verified_facts: List[str] = Field(default_factory=list)
    citations: List[CopilotCitationResponse] = Field(default_factory=list)
    score_comparisons: List[CopilotScoreComparisonResponse] = Field(
        default_factory=list
    )
    privacy_notice: str = ""


@router.post("/screen/{session_id}/ask", response_model=CopilotAskResponse)
def ask_sophtrix_copilot(
    session_id: str,
    payload: CopilotAskRequest,
    db: Session = Depends(get_db),
) -> CopilotAskResponse:
    session_data = load_screening_session(db, session_id)
    if session_data is None:
        raise HTTPException(status_code=404, detail=f"Session '{session_id}' not found.")

    sim = simulate_session(
        session_id=session_id,
        payload=SimulateRequest(
            weights=payload.weights,
            skill_overrides=payload.skill_overrides,
        ),
        db=db,
    )
    cand_dicts = [c.model_dump(mode="json") for c in sim.candidates]
    parsed_resumes_by_id = {
        c["candidate_id"]: c["parsed_resume"] for c in session_data["candidates"]
    }

    result = answer_copilot_question(
        question=payload.question,
        candidates=cand_dicts,
        parsed_resumes_by_id=parsed_resumes_by_id,
        weights=sim.weights,
        blind_mode=payload.blind_mode,
        allow_external_llm=payload.allow_external_llm,
        parsed_jd=sim.parsed_jd.model_dump(mode="json"),
    )

    return CopilotAskResponse(
        intent=result.intent,
        engine_mode=result.engine_mode,
        answer=result.answer,
        verified_facts=result.verified_facts,
        citations=[
            CopilotCitationResponse(
                candidate_id=c.candidate_id,
                candidate_name=c.candidate_name,
                snippet=c.snippet,
                section=c.section,
                strength_label=c.strength_label,
                score=c.score,
            )
            for c in result.citations
        ],
        score_comparisons=[
            CopilotScoreComparisonResponse(
                candidate_id=s.candidate_id,
                candidate_name=s.candidate_name,
                rank=s.rank,
                final_score=s.final_score,
                skills_score=s.skills_score,
                semantic_score=s.semantic_score,
                experience_score=s.experience_score,
                reranker_score=s.reranker_score,
                evidence_coverage_score=s.evidence_coverage_score,
                missing_mandatory=s.missing_mandatory,
            )
            for s in result.score_comparisons
        ],
        privacy_notice=result.privacy_notice,
    )


@router.get("/sessions")
def get_sessions(db: Session = Depends(get_db)) -> Dict[str, Any]:
    return {"sessions": list_screening_sessions(db)}


@router.get("/sessions/latest", response_model=Optional[ScreeningSessionResponse])
def get_latest_session(
    db: Session = Depends(get_db),
) -> Optional[ScreeningSessionResponse]:
    session_data = load_latest_screening_session(db)
    if session_data is None:
        return None
    return simulate_session(
        session_id=session_data["session_id"],
        payload=SimulateRequest(),
        db=db,
    )


@router.get("/sessions/{session_id}", response_model=ScreeningSessionResponse)
def get_session_by_id(
    session_id: str,
    db: Session = Depends(get_db),
) -> ScreeningSessionResponse:
    session_data = load_screening_session(db, session_id)
    if session_data is None:
        raise HTTPException(
            status_code=404, detail=f"Session '{session_id}' not found."
        )
    return simulate_session(
        session_id=session_id,
        payload=SimulateRequest(),
        db=db,
    )


@router.get("/evaluation/benchmark")
def get_evaluation_benchmark() -> Dict[str, Any]:
    report = run_evaluation()
    return {
        "strategies": [
            {
                "strategy_name": s.strategy_name,
                "precision_at_3": s.precision_at_3,
                "ndcg_at_5": s.ndcg_at_5,
                "keyword_stuffer_trap_rate": s.keyword_stuffer_trap_rate,
                "ranked_files": s.ranked_files,
                "scores": s.scores,
            }
            for s in report.strategies
        ],
        "per_candidate_ranks": report.per_candidate_ranks,
    }


class AuthUserPayload(BaseModel):
    id: str
    name: str
    email: str
    role: str = "recruiter"
    is_guest: bool = False


class AuthResponse(BaseModel):
    token: str
    user: AuthUserPayload


class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=128)
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)


@router.post("/auth/register", response_model=AuthResponse, status_code=201)
def register_user(
    payload: RegisterRequest,
    db: Session = Depends(get_db),
) -> AuthResponse:
    email = payload.email.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    if get_user_by_email(db, email) is not None:
        raise HTTPException(
            status_code=409, detail="An account with this email already exists."
        )

    user_id = f"usr_{uuid.uuid4().hex[:12]}"
    record = create_user(
        db,
        user_id=user_id,
        name=payload.name.strip(),
        email=email,
        password_hash=hash_password(payload.password),
        role="recruiter",
    )
    token = create_access_token(
        user_id=record.id,
        name=record.name,
        email=record.email,
        role=record.role,
        is_guest=False,
    )
    return AuthResponse(
        token=token,
        user=AuthUserPayload(
            id=record.id,
            name=record.name,
            email=record.email,
            role=record.role,
            is_guest=False,
        ),
    )


@router.post("/auth/login", response_model=AuthResponse)
def login_user(
    payload: LoginRequest,
    db: Session = Depends(get_db),
) -> AuthResponse:
    record = get_user_by_email(db, payload.email)
    if record is None or not verify_password(payload.password, record.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    token = create_access_token(
        user_id=record.id,
        name=record.name,
        email=record.email,
        role=record.role,
        is_guest=False,
    )
    return AuthResponse(
        token=token,
        user=AuthUserPayload(
            id=record.id,
            name=record.name,
            email=record.email,
            role=record.role,
            is_guest=False,
        ),
    )


@router.post("/auth/guest", response_model=AuthResponse)
def enter_as_guest() -> AuthResponse:
    guest_id = f"guest_{uuid.uuid4().hex[:10]}"
    token = create_access_token(
        user_id=guest_id,
        name="Guest Recruiter",
        email="guest@sophtrix.local",
        role="guest",
        is_guest=True,
    )
    return AuthResponse(
        token=token,
        user=AuthUserPayload(
            id=guest_id,
            name="Guest Recruiter",
            email="guest@sophtrix.local",
            role="guest",
            is_guest=True,
        ),
    )


@router.get("/auth/me", response_model=AuthUserPayload)
def get_current_user(
    authorization: Optional[str] = Header(default=None),
) -> AuthUserPayload:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing bearer token.")
    token = authorization.split(" ", 1)[1].strip()
    payload = verify_access_token(token)
    if payload is None:
        raise HTTPException(status_code=401, detail="Invalid or expired token.")
    return AuthUserPayload(
        id=str(payload["sub"]),
        name=str(payload["name"]),
        email=str(payload["email"]),
        role=str(payload.get("role", "recruiter")),
        is_guest=bool(payload.get("is_guest", False)),
    )
