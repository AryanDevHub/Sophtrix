from __future__ import annotations

from dataclasses import dataclass, field
from typing import Dict, List, Literal, Optional, Sequence, Tuple

from app.models.schemas import (
    CandidateScoreBreakdown,
    EvidenceStrength,
    JDRequirement,
    RequirementImportance,
    ResumeEvidenceItem,
    ScoringWeights,
)

STABILITY_PRESETS: Dict[str, ScoringWeights] = {
    "Balanced": ScoringWeights(skills=0.45, semantic=0.30, experience=0.15, reranker=0.10),
    "Skills-Focused": ScoringWeights(skills=0.65, semantic=0.20, experience=0.10, reranker=0.05),
    "Experience-Focused": ScoringWeights(skills=0.30, semantic=0.20, experience=0.45, reranker=0.05),
    "Semantic-Focused": ScoringWeights(skills=0.25, semantic=0.55, experience=0.10, reranker=0.10),
}


@dataclass
class CachedCandidateComponents:
    """Cached deterministic per-candidate evaluation outputs for instant re-ranking."""

    candidate_id: str
    candidate_name: str
    file_name: str
    skill_score: float
    semantic_score: float
    experience_score: float
    reranker_score: float
    evidence_coverage_score: float
    evidence_items: List[ResumeEvidenceItem] = field(default_factory=list)
    interview_questions: List[str] = field(default_factory=list)
    parse_warnings: List[str] = field(default_factory=list)


@dataclass
class CounterfactualDelta:
    skill: str
    score_delta: float
    new_final_score: float
    new_rank: int


@dataclass
class WhatIfCandidateResult:
    candidate_id: str
    candidate_name: str
    rank: int
    final_score: float
    skill_score: float
    semantic_score: float
    experience_score: float
    reranker_score: float
    counterfactual_deltas: List[CounterfactualDelta] = field(default_factory=list)


def compute_experience_score(
    candidate_years: float, min_required_years: float
) -> float:
    """
    Compute experience score (0-100).
    Never penalizes overqualified candidates (>= min_required_years -> 100.0).
    """
    if min_required_years <= 0.0:
        return 100.0
    if candidate_years <= 0.0:
        return 0.0
    if candidate_years >= min_required_years:
        return 100.0
    return round((candidate_years / min_required_years) * 100.0, 6)


def normalize_weights(weights: ScoringWeights) -> Tuple[float, float, float, float]:
    """Normalize ScoringWeights so all four weights sum to 1.0."""
    total = weights.skills + weights.semantic + weights.experience + weights.reranker
    if total <= 0.0:
        raise ValueError("ScoringWeights must sum to a positive value.")
    return (
        weights.skills / total,
        weights.semantic / total,
        weights.experience / total,
        weights.reranker / total,
    )


def compute_final_score(
    skill_score: float,
    semantic_score: float,
    experience_score: float,
    reranker_score: float,
    weights: ScoringWeights,
) -> float:
    """Combine cached component scores using normalized ScoringWeights."""
    w_skills, w_sem, w_exp, w_rerank = normalize_weights(weights)
    score = (
        w_skills * skill_score
        + w_sem * semantic_score
        + w_exp * experience_score
        + w_rerank * reranker_score
    )
    return round(max(0.0, min(100.0, score)), 6)


def _rank_candidates_for_weights(
    candidates: Sequence[CachedCandidateComponents],
    weights: ScoringWeights,
) -> Dict[str, int]:
    scored = [
        (
            compute_final_score(
                c.skill_score,
                c.semantic_score,
                c.experience_score,
                c.reranker_score,
                weights,
            ),
            c.candidate_id,
        )
        for c in candidates
    ]
    scored.sort(key=lambda item: (-item[0], item[1]))
    return {cid: idx + 1 for idx, (_, cid) in enumerate(scored)}


def _stability_label_from_spread(spread: int) -> str:
    if spread <= 1:
        return "Highly Stable"
    if spread <= 3:
        return "Moderate Variance"
    return "Config-Sensitive"


def rank_candidates(
    candidates: Sequence[CachedCandidateComponents],
    weights: Optional[ScoringWeights] = None,
    presets: Optional[Dict[str, ScoringWeights]] = None,
) -> List[CandidateScoreBreakdown]:
    """
    Rank candidates deterministically and compute Ranking Stability Analysis
    across the 4 preset weight configurations.
    """
    if not candidates:
        return []

    active_weights = weights or ScoringWeights()
    active_presets = presets or STABILITY_PRESETS

    preset_ranks: Dict[str, Dict[str, int]] = {
        preset_name: _rank_candidates_for_weights(candidates, preset_weights)
        for preset_name, preset_weights in active_presets.items()
    }

    breakdowns: List[CandidateScoreBreakdown] = []
    for c in candidates:
        final_score = compute_final_score(
            c.skill_score,
            c.semantic_score,
            c.experience_score,
            c.reranker_score,
            active_weights,
        )
        c_ranks = {
            preset_name: rank_map[c.candidate_id]
            for preset_name, rank_map in preset_ranks.items()
        }
        rank_values = list(c_ranks.values())
        spread = (max(rank_values) - min(rank_values)) if rank_values else 0
        stability_label = _stability_label_from_spread(spread)

        breakdowns.append(
            CandidateScoreBreakdown(
                candidate_id=c.candidate_id,
                candidate_name=c.candidate_name,
                file_name=c.file_name,
                final_score=final_score,
                skills_score=round(c.skill_score, 6),
                semantic_score=round(c.semantic_score, 6),
                experience_score=round(c.experience_score, 6),
                reranker_score=round(c.reranker_score, 6),
                evidence_items=list(c.evidence_items),
                evidence_coverage_score=round(c.evidence_coverage_score, 6),
                stability_ranks=c_ranks,
                stability_label=stability_label,
                interview_questions=list(c.interview_questions),
                parse_warnings=list(c.parse_warnings),
            )
        )

    breakdowns.sort(key=lambda b: (-b.final_score, b.candidate_id))
    return breakdowns


def _recompute_skill_score_with_overrides(
    evidence_items: Sequence[ResumeEvidenceItem],
    base_requirements: Sequence[JDRequirement],
    skill_overrides: Optional[Dict[str, Literal["mandatory", "preferred", "ignored"]]] = None,
    simulated_demonstrated_skill: Optional[str] = None,
) -> float:
    req_weight_map: Dict[str, float] = {
        req.skill.lower(): float(req.weight) for req in base_requirements
    }
    overrides_lower = {
        k.lower(): v for k, v in (skill_overrides or {}).items()
    }
    sim_lower = simulated_demonstrated_skill.lower() if simulated_demonstrated_skill else None

    weighted_sum = 0.0
    total_weight = 0.0

    for item in evidence_items:
        key = item.requirement.lower()
        mode = overrides_lower.get(key)
        if mode == "ignored":
            continue
        if mode == "mandatory":
            weight = float(RequirementImportance.mandatory.value)
        elif mode == "preferred":
            weight = float(RequirementImportance.preferred.value)
        else:
            weight = req_weight_map.get(key, float(RequirementImportance.mandatory.value))

        item_score = 1.0 if (sim_lower and key == sim_lower) else item.score
        weighted_sum += weight * item_score
        total_weight += weight

    if total_weight <= 0.0:
        return 0.0
    return round(100.0 * weighted_sum / total_weight, 6)


def simulate_what_if(
    candidates: Sequence[CachedCandidateComponents],
    base_requirements: Sequence[JDRequirement],
    weights: Optional[ScoringWeights] = None,
    skill_overrides: Optional[Dict[str, Literal["mandatory", "preferred", "ignored"]]] = None,
    compute_counterfactuals: bool = True,
) -> List[WhatIfCandidateResult]:
    """
    Instantaneously re-rank candidates from cached components under modified
    weights or skill importance overrides, and compute counterfactual deltas for
    each candidate's missing skills.
    """
    if not candidates:
        return []

    active_weights = weights or ScoringWeights()

    # Step 1: Compute baseline what-if scores
    updated_rows: List[Tuple[CachedCandidateComponents, float, float]] = []
    for c in candidates:
        if skill_overrides:
            new_skill_score = _recompute_skill_score_with_overrides(
                c.evidence_items, base_requirements, skill_overrides=skill_overrides
            )
        else:
            new_skill_score = round(c.skill_score, 6)

        new_final = compute_final_score(
            new_skill_score,
            c.semantic_score,
            c.experience_score,
            c.reranker_score,
            active_weights,
        )
        updated_rows.append((c, new_skill_score, new_final))

    # Deterministic sort
    updated_rows.sort(key=lambda row: (-row[2], row[0].candidate_id))

    # Step 2: Compute counterfactual deltas for each missing skill
    results: List[WhatIfCandidateResult] = []
    overrides_lower = {k.lower(): v for k, v in (skill_overrides or {}).items()}

    for rank_idx, (c, new_skill_score, new_final) in enumerate(updated_rows, start=1):
        deltas: List[CounterfactualDelta] = []
        if compute_counterfactuals:
            for item in c.evidence_items:
                if item.strength != EvidenceStrength.missing:
                    continue
                if overrides_lower.get(item.requirement.lower()) == "ignored":
                    continue

                cf_skill_score = _recompute_skill_score_with_overrides(
                    c.evidence_items,
                    base_requirements,
                    skill_overrides=skill_overrides,
                    simulated_demonstrated_skill=item.requirement,
                )
                cf_final = compute_final_score(
                    cf_skill_score,
                    c.semantic_score,
                    c.experience_score,
                    c.reranker_score,
                    active_weights,
                )
                score_delta = round(cf_final - new_final, 6)

                # Determine new rank against all other candidates' current scores
                better_count = 0
                for other_c, _, other_final in updated_rows:
                    if other_c.candidate_id == c.candidate_id:
                        continue
                    if (other_final > cf_final) or (
                        other_final == cf_final and other_c.candidate_id < c.candidate_id
                    ):
                        better_count += 1
                new_rank = better_count + 1

                deltas.append(
                    CounterfactualDelta(
                        skill=item.requirement,
                        score_delta=score_delta,
                        new_final_score=cf_final,
                        new_rank=new_rank,
                    )
                )

            deltas.sort(key=lambda d: (-d.score_delta, d.skill.lower()))

        results.append(
            WhatIfCandidateResult(
                candidate_id=c.candidate_id,
                candidate_name=c.candidate_name,
                rank=rank_idx,
                final_score=new_final,
                skill_score=new_skill_score,
                semantic_score=round(c.semantic_score, 6),
                experience_score=round(c.experience_score, 6),
                reranker_score=round(c.reranker_score, 6),
                counterfactual_deltas=deltas,
            )
        )

    return results
