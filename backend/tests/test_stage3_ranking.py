from __future__ import annotations

import hashlib
import sys
from pathlib import Path
from typing import Sequence

import numpy as np
import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.extraction.section_extractor import (
    parse_job_description,
    parse_resume_sections,
)
from app.matching.reranker import compute_reranker_score, sigmoid_normalize
from app.matching.semantic_engine import (
    calibrate_cosine_similarity,
    compute_semantic_match,
    find_top_evidence_for_responsibilities,
)
from app.models.schemas import (
    EvidenceStrength,
    JDRequirement,
    RequirementImportance,
    ResumeEvidenceItem,
    ScoringWeights,
    SectionType,
)
from app.ranking.hybrid_ranker import (
    CachedCandidateComponents,
    compute_experience_score,
    compute_final_score,
    rank_candidates,
    simulate_what_if,
)


class _DeterministicStubEmbedder:
    """Fast deterministic bag-of-words/hash embedder for unit testing without downloads."""

    model_name = "deterministic-stub-embedder"

    def encode(
        self,
        texts: Sequence[str],
        normalize_embeddings: bool = True,
        show_progress_bar: bool = False,
        convert_to_numpy: bool = True,
    ) -> np.ndarray:
        dim = 64
        vecs = np.zeros((len(texts), dim), dtype=np.float32)
        for row_idx, text in enumerate(texts):
            for token in text.lower().split():
                h = int(hashlib.sha256(token.encode("utf-8")).hexdigest(), 16)
                vecs[row_idx, h % dim] += 1.0
            if normalize_embeddings:
                norm = np.linalg.norm(vecs[row_idx])
                if norm > 0:
                    vecs[row_idx] /= norm
        return vecs


class _DeterministicStubReranker:
    def predict(self, pairs: Sequence[tuple[str, str]]) -> list[float]:
        return [1.25 for _ in pairs]


def test_semantic_calibration_and_reproducibility_to_6_decimals() -> None:
    # Monotonicity and boundary checks
    assert calibrate_cosine_similarity(-0.2) == 0.0
    assert calibrate_cosine_similarity(0.0) == 0.0
    assert calibrate_cosine_similarity(1.0) == 100.0
    low = calibrate_cosine_similarity(0.35)
    mid = calibrate_cosine_similarity(0.55)
    high = calibrate_cosine_similarity(0.80)
    assert 0.0 < low < mid < high < 100.0

    jd = parse_job_description(
        """
        Senior Backend Engineer
        Responsibilities
        - Build distributed Python FastAPI services
        - Optimize PostgreSQL query performance
        """
    )
    resume = parse_resume_sections(
        "c1",
        "c1.pdf",
        """
        Alice Ray
        Experience
        Backend Engineer
        Jan 2021 - Jan 2025
        Built distributed Python FastAPI services for high-throughput APIs.
        Designed PostgreSQL indexing strategies.
        """,
    )

    embedder = _DeterministicStubEmbedder()
    r1 = compute_semantic_match(jd, resume, model=embedder)
    r2 = compute_semantic_match(jd, resume, model=embedder)

    assert r1.raw_cosine_similarity == pytest.approx(r2.raw_cosine_similarity, abs=1e-6)
    assert r1.semantic_score == pytest.approx(r2.semantic_score, abs=1e-6)

    ev = find_top_evidence_for_responsibilities(
        jd.responsibilities,
        resume.sections[SectionType.experience],
        model=embedder,
    )
    assert len(ev) == 2
    assert "FastAPI" in ev[0].best_bullet
    assert "PostgreSQL" in ev[1].best_bullet


def test_reranker_sigmoid_and_optional_disable() -> None:
    assert sigmoid_normalize(0.0) == pytest.approx(50.0, abs=1e-6)
    assert compute_reranker_score("jd", "exp", enabled=False) == 0.0

    stub = _DeterministicStubReranker()
    s1 = compute_reranker_score("jd summary", "exp summary", enabled=True, model=stub)
    s2 = compute_reranker_score("jd summary", "exp summary", enabled=True, model=stub)
    assert s1 == pytest.approx(s2, abs=1e-6)
    assert 70.0 < s1 < 80.0


def test_experience_score_no_overqualification_penalty() -> None:
    assert compute_experience_score(10.0, 4.0) == 100.0
    assert compute_experience_score(4.0, 4.0) == 100.0
    assert compute_experience_score(2.0, 4.0) == pytest.approx(50.0, abs=1e-6)


def test_stability_analysis_rank_spread_and_labels() -> None:
    # 5 candidates:
    # - top_all: #1 across all presets -> Highly Stable (spread = 0)
    # - specialist: #2 in Skills-Focused, #5 in Experience-Focused (spread = 3 or 4)
    candidates = [
        CachedCandidateComponents("c1_top", "Top Candidate", "1.pdf", 95.0, 95.0, 95.0, 90.0, 100.0),
        CachedCandidateComponents("c2_skill", "Skill Specialist", "2.pdf", 94.0, 30.0, 10.0, 40.0, 90.0),
        CachedCandidateComponents("c3_exp", "Exp Veteran", "3.pdf", 35.0, 40.0, 94.0, 40.0, 80.0),
        CachedCandidateComponents("c4_sem", "Semantic Match", "4.pdf", 40.0, 93.0, 40.0, 40.0, 80.0),
        CachedCandidateComponents("c5_mid", "Balanced Mid", "5.pdf", 65.0, 65.0, 65.0, 60.0, 75.0),
    ]

    ranked_1 = rank_candidates(candidates)
    ranked_2 = rank_candidates(candidates)
    assert ranked_1 == ranked_2

    by_id = {b.candidate_id: b for b in ranked_1}
    assert by_id["c1_top"].stability_label == "Highly Stable"
    assert all(r == 1 for r in by_id["c1_top"].stability_ranks.values())

    # c2_skill ranks #2 in Skills-Focused (94*0.65+...) vs #5 in Experience/Semantic-Focused -> spread = 3 or 4
    c2_ranks = list(by_id["c2_skill"].stability_ranks.values())
    assert max(c2_ranks) - min(c2_ranks) >= 3


def test_what_if_weights_skill_toggles_and_counterfactual_deltas() -> None:
    reqs = [
        JDRequirement(skill="Python", importance=RequirementImportance.mandatory, weight=2.0),
        JDRequirement(skill="Kubernetes", importance=RequirementImportance.mandatory, weight=2.0),
    ]

    c_alice = CachedCandidateComponents(
        candidate_id="alice",
        candidate_name="Alice",
        file_name="alice.pdf",
        skill_score=50.0,
        semantic_score=80.0,
        experience_score=100.0,
        reranker_score=70.0,
        evidence_coverage_score=100.0,
        evidence_items=[
            ResumeEvidenceItem(
                requirement="Python",
                section=SectionType.experience,
                strength=EvidenceStrength.demonstrated,
                score=1.0,
            ),
            ResumeEvidenceItem(
                requirement="Kubernetes",
                section=SectionType.other,
                strength=EvidenceStrength.missing,
                score=0.0,
            ),
        ],
    )
    c_bob = CachedCandidateComponents(
        candidate_id="bob",
        candidate_name="Bob",
        file_name="bob.pdf",
        skill_score=100.0,
        semantic_score=60.0,
        experience_score=60.0,
        reranker_score=60.0,
        evidence_coverage_score=100.0,
        evidence_items=[
            ResumeEvidenceItem(
                requirement="Python",
                section=SectionType.experience,
                strength=EvidenceStrength.demonstrated,
                score=1.0,
            ),
            ResumeEvidenceItem(
                requirement="Kubernetes",
                section=SectionType.experience,
                strength=EvidenceStrength.demonstrated,
                score=1.0,
            ),
        ],
    )

    # Under default weights:
    # Alice: 0.45*50 + 0.30*80 + 0.15*100 + 0.10*70 = 22.5 + 24 + 15 + 7 = 68.5
    # Bob:   0.45*100 + 0.30*60 + 0.15*60 + 0.10*60 = 45 + 18 + 9 + 6 = 78.0
    res_default = simulate_what_if([c_alice, c_bob], reqs)
    assert res_default[0].candidate_id == "bob"
    assert res_default[1].candidate_id == "alice"
    assert res_default[1].final_score == pytest.approx(68.5, abs=1e-6)

    # Alice counterfactual for missing Kubernetes:
    # Adding Kubernetes raises skill_score from 50 -> 100 (+50 * 0.45 = +22.5 pts), new score = 91.0, new_rank = 1
    assert len(res_default[1].counterfactual_deltas) == 1
    k8s_delta = res_default[1].counterfactual_deltas[0]
    assert k8s_delta.skill == "Kubernetes"
    assert k8s_delta.score_delta == pytest.approx(22.5, abs=1e-6)
    assert k8s_delta.new_final_score == pytest.approx(91.0, abs=1e-6)
    assert k8s_delta.new_rank == 1

    # Ignore Kubernetes in JD -> Alice's skill_score becomes 100.0, Alice beats Bob!
    res_ignored = simulate_what_if(
        [c_alice, c_bob],
        reqs,
        skill_overrides={"Kubernetes": "ignored"},
    )
    assert res_ignored[0].candidate_id == "alice"
    assert res_ignored[0].skill_score == pytest.approx(100.0, abs=1e-6)

    # Shift weights heavily toward experience/semantic -> Alice beats Bob
    res_exp = simulate_what_if(
        [c_alice, c_bob],
        reqs,
        weights=ScoringWeights(skills=0.10, semantic=0.40, experience=0.40, reranker=0.10),
    )
    assert res_exp[0].candidate_id == "alice"
    assert compute_final_score(50.0, 80.0, 100.0, 70.0, ScoringWeights()) == pytest.approx(68.5, abs=1e-6)
