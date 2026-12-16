from __future__ import annotations

import json
import math
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional, Sequence

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

ROOT_DIR = Path(__file__).resolve().parents[3]
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.evidence.evidence_engine import SkillTaxonomy, evaluate_candidate_evidence
from app.extraction.section_extractor import (
    parse_job_description,
    parse_resume_sections,
)
from app.matching.reranker import compute_reranker_score
from app.matching.semantic_engine import compute_semantic_match, get_embedding_model
from app.models.schemas import ScoringWeights, SectionType
from app.parsers.document_parser import extract_text_from_file
from app.ranking.hybrid_ranker import (
    CachedCandidateComponents,
    compute_experience_score,
    rank_candidates,
)

DEFAULT_JD_PATH = ROOT_DIR / "datasets" / "benchmark" / "sample_jd.txt"
DEFAULT_GROUND_TRUTH_PATH = ROOT_DIR / "datasets" / "benchmark" / "ground_truth.json"
DEFAULT_RESUMES_DIR = ROOT_DIR / "datasets" / "synthetic_resumes"
KEYWORD_STUFFER_FILENAME = "04_vikram_rao_keyword_stuffer.pdf"


@dataclass
class StrategyMetrics:
    strategy_name: str
    precision_at_3: float
    ndcg_at_5: float
    keyword_stuffer_trap_rate: float
    ranked_files: List[str] = field(default_factory=list)
    scores: Dict[str, float] = field(default_factory=dict)


@dataclass
class EvaluationReport:
    strategies: List[StrategyMetrics]
    per_candidate_ranks: Dict[str, Dict[str, int]]


def _precision_at_k(ranked_files: Sequence[str], rel_map: Dict[str, int], k: int = 3) -> float:
    top_k = ranked_files[:k]
    if not top_k:
        return 0.0
    hits = sum(1 for fname in top_k if rel_map.get(fname, 0) >= 2)
    return round(hits / len(top_k), 4)


def _ndcg_at_k(ranked_files: Sequence[str], rel_map: Dict[str, int], k: int = 5) -> float:
    def _dcg(rels: Sequence[int]) -> float:
        return sum(((2**r) - 1) / math.log2(idx + 2) for idx, r in enumerate(rels))

    actual_rels = [rel_map.get(fname, 0) for fname in ranked_files[:k]]
    ideal_rels = sorted(rel_map.values(), reverse=True)[:k]
    idcg = _dcg(ideal_rels)
    if idcg <= 0.0:
        return 0.0
    return round(_dcg(actual_rels) / idcg, 4)


def _stuffer_trap_rate(ranked_files: Sequence[str], k: int = 3) -> float:
    return 1.0 if KEYWORD_STUFFER_FILENAME in ranked_files[:k] else 0.0


def run_evaluation(
    jd_path: Optional[Path] = None,
    ground_truth_path: Optional[Path] = None,
    resumes_dir: Optional[Path] = None,
    weights: Optional[ScoringWeights] = None,
) -> EvaluationReport:
    """Evaluate Baseline A (TF-IDF), Baseline B (Dense), and Sophtrix Hybrid Ranker."""
    jd_file = jd_path or DEFAULT_JD_PATH
    gt_file = ground_truth_path or DEFAULT_GROUND_TRUTH_PATH
    res_dir = resumes_dir or DEFAULT_RESUMES_DIR

    jd_text = jd_file.read_text(encoding="utf-8")
    parsed_jd = parse_job_description(jd_text)
    ground_truth = json.loads(gt_file.read_text(encoding="utf-8"))
    rel_map: Dict[str, int] = {
        fname: int(meta["relevance"]) for fname, meta in ground_truth.items()
    }

    resume_files = sorted(
        [p for p in res_dir.iterdir() if p.suffix.lower() in {".pdf", ".docx"}]
    )

    raw_texts: Dict[str, str] = {}
    parsed_resumes = {}
    parse_warnings_map: Dict[str, List[str]] = {}

    for path in resume_files:
        text, warnings = extract_text_from_file(path)
        raw_texts[path.name] = text
        parsed = parse_resume_sections(
            candidate_id=path.stem,
            file_name=path.name,
            raw_text=text,
        )
        parsed.parse_warnings = list(dict.fromkeys(warnings + parsed.parse_warnings))
        parsed_resumes[path.name] = parsed
        parse_warnings_map[path.name] = parsed.parse_warnings

    ordered_names = [p.name for p in resume_files]

    # --- Strategy 1: Baseline A (TF-IDF Keyword Cosine) ---
    corpus = [jd_text] + [raw_texts[name] for name in ordered_names]
    vectorizer = TfidfVectorizer(stop_words="english")
    tfidf_matrix = vectorizer.fit_transform(corpus)
    tfidf_sims = cosine_similarity(tfidf_matrix[0:1], tfidf_matrix[1:]).flatten()

    tfidf_scores = {
        name: round(float(tfidf_sims[idx]) * 100.0, 4)
        for idx, name in enumerate(ordered_names)
    }
    tfidf_ranked = sorted(ordered_names, key=lambda n: (-tfidf_scores[n], n))
    baseline_a = StrategyMetrics(
        strategy_name="Baseline A (TF-IDF)",
        precision_at_3=_precision_at_k(tfidf_ranked, rel_map, 3),
        ndcg_at_5=_ndcg_at_k(tfidf_ranked, rel_map, 5),
        keyword_stuffer_trap_rate=_stuffer_trap_rate(tfidf_ranked, 3),
        ranked_files=tfidf_ranked,
        scores=tfidf_scores,
    )

    # --- Strategy 2: Baseline B (Dense Embedding Only) ---
    embedder = get_embedding_model()
    dense_vecs = embedder.encode(
        corpus,
        normalize_embeddings=True,
        show_progress_bar=False,
        convert_to_numpy=True,
    )
    dense_arr = np.asarray(dense_vecs, dtype=np.float32)
    dense_sims = np.matmul(dense_arr[0:1], dense_arr[1:].T).flatten()
    dense_scores = {
        name: round(float(dense_sims[idx]) * 100.0, 4)
        for idx, name in enumerate(ordered_names)
    }
    dense_ranked = sorted(ordered_names, key=lambda n: (-dense_scores[n], n))
    baseline_b = StrategyMetrics(
        strategy_name="Baseline B (Dense Only)",
        precision_at_3=_precision_at_k(dense_ranked, rel_map, 3),
        ndcg_at_5=_ndcg_at_k(dense_ranked, rel_map, 5),
        keyword_stuffer_trap_rate=_stuffer_trap_rate(dense_ranked, 3),
        ranked_files=dense_ranked,
        scores=dense_scores,
    )

    # --- Strategy 3: Sophtrix Hybrid Matrix Engine ---
    taxonomy = SkillTaxonomy()
    active_weights = weights or ScoringWeights()
    reranker_enabled = active_weights.reranker > 0.0
    jd_summary = "\n".join(
        ([parsed_jd.role_title] if parsed_jd.role_title else [])
        + parsed_jd.responsibilities
    ).strip() or jd_text

    cached_candidates: List[CachedCandidateComponents] = []
    for name in ordered_names:
        parsed = parsed_resumes[name]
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

        cached_candidates.append(
            CachedCandidateComponents(
                candidate_id=parsed.candidate_id,
                candidate_name=parsed.candidate_name or name,
                file_name=name,
                skill_score=ev.skill_score,
                semantic_score=sem.semantic_score,
                experience_score=exp_score,
                reranker_score=rerank_score,
                evidence_coverage_score=ev.evidence_coverage_score,
                evidence_items=ev.evidence_items,
                interview_questions=ev.interview_questions,
                parse_warnings=parsed.parse_warnings,
            )
        )

    no_rerank_weights = ScoringWeights(
        skills=active_weights.skills,
        semantic=active_weights.semantic,
        experience=active_weights.experience,
        reranker=0.0,
    )
    no_rerank_breakdowns = rank_candidates(cached_candidates, weights=no_rerank_weights)
    no_rerank_ranked = [b.file_name for b in no_rerank_breakdowns]
    no_rerank_scores = {
        b.file_name: round(b.final_score, 4) for b in no_rerank_breakdowns
    }
    no_rerank_metrics = StrategyMetrics(
        strategy_name="Sophtrix (No Reranker)",
        precision_at_3=_precision_at_k(no_rerank_ranked, rel_map, 3),
        ndcg_at_5=_ndcg_at_k(no_rerank_ranked, rel_map, 5),
        keyword_stuffer_trap_rate=_stuffer_trap_rate(no_rerank_ranked, 3),
        ranked_files=no_rerank_ranked,
        scores=no_rerank_scores,
    )

    hybrid_breakdowns = rank_candidates(cached_candidates, weights=active_weights)
    hybrid_ranked = [b.file_name for b in hybrid_breakdowns]
    hybrid_scores = {b.file_name: round(b.final_score, 4) for b in hybrid_breakdowns}

    sophtrix_metrics = StrategyMetrics(
        strategy_name="Sophtrix Hybrid Matrix",
        precision_at_3=_precision_at_k(hybrid_ranked, rel_map, 3),
        ndcg_at_5=_ndcg_at_k(hybrid_ranked, rel_map, 5),
        keyword_stuffer_trap_rate=_stuffer_trap_rate(hybrid_ranked, 3),
        ranked_files=hybrid_ranked,
        scores=hybrid_scores,
    )

    per_candidate_ranks: Dict[str, Dict[str, int]] = {}
    for name in ordered_names:
        per_candidate_ranks[name] = {
            "relevance": rel_map.get(name, 0),
            baseline_a.strategy_name: tfidf_ranked.index(name) + 1,
            baseline_b.strategy_name: dense_ranked.index(name) + 1,
            no_rerank_metrics.strategy_name: no_rerank_ranked.index(name) + 1,
            sophtrix_metrics.strategy_name: hybrid_ranked.index(name) + 1,
        }

    return EvaluationReport(
        strategies=[baseline_a, baseline_b, no_rerank_metrics, sophtrix_metrics],
        per_candidate_ranks=per_candidate_ranks,
    )


def print_evaluation_report(report: EvaluationReport) -> None:
    print("\n=== SOPHTRIX EVALUATION LAB: BENCHMARK SUMMARY ===")
    print(f"{'Strategy':<28} | {'P@3':>6} | {'NDCG@5':>7} | {'Stuffer Trap':>12}")
    print("-" * 64)
    for s in report.strategies:
        print(
            f"{s.strategy_name:<28} | {s.precision_at_3:>6.2f} | "
            f"{s.ndcg_at_5:>7.4f} | {s.keyword_stuffer_trap_rate:>12.2f}"
        )

    print("\n=== PER-CANDIDATE RANK COMPARISON ===")
    print(
        f"{'Candidate File':<42} | {'Rel':>3} | {'TF-IDF':>6} | {'Dense':>5} | {'NoRerank':>8} | {'Sophtrix':>8}"
    )
    print("-" * 87)
    sorted_items = sorted(
        report.per_candidate_ranks.items(),
        key=lambda kv: kv[1]["Sophtrix Hybrid Matrix"],
    )
    for fname, ranks in sorted_items:
        print(
            f"{fname:<42} | {ranks['relevance']:>3} | "
            f"{ranks['Baseline A (TF-IDF)']:>6} | "
            f"{ranks['Baseline B (Dense Only)']:>5} | "
            f"{ranks['Sophtrix (No Reranker)']:>8} | "
            f"{ranks['Sophtrix Hybrid Matrix']:>8}"
        )


if __name__ == "__main__":
    eval_report = run_evaluation()
    print_evaluation_report(eval_report)
