from __future__ import annotations

import json
import tempfile
import uuid
from pathlib import Path
from typing import Any, Dict, List, Literal, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database.db import (
    SessionLocal,
    append_audit_event,
    list_screening_sessions,
    load_latest_screening_session,
    load_screening_session,
    save_screening_session,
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


class CandidateEvaluationResponse(CandidateScoreBreakdown):
    rank: int = 1
    total_experience_years: float = 0.0
    experience_confidence: str = "Low"
    extracted_skills: List[str] = Field(default_factory=list)
    counterfactual_deltas: List[CounterfactualDeltaResponse] = Field(default_factory=list)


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

    responses: List[CandidateEvaluationResponse] = []
    for idx, b in enumerate(breakdowns, start=1):
        cid = b.candidate_id
        responses.append(
            CandidateEvaluationResponse(
                **b.model_dump(),
                rank=idx,
                total_experience_years=exp_years_map[cid],
                experience_confidence=exp_conf_map[cid],
                extracted_skills=skills_map[cid],
                counterfactual_deltas=[
                    CounterfactualDeltaResponse(
                        skill=d.skill,
                        score_delta=d.score_delta,
                        new_final_score=d.new_final_score,
                        new_rank=d.new_rank,
                    )
                    for d in cf_map.get(cid, [])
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
