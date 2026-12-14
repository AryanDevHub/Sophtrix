from __future__ import annotations

import sys
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.evidence.evidence_engine import SkillTaxonomy, evaluate_candidate_evidence
from app.extraction.section_extractor import (
    parse_job_description,
    parse_resume_sections,
)
from app.models.schemas import EvidenceStrength, SectionType


def test_punctuation_and_boundary_safe_taxonomy_matching() -> None:
    tax = SkillTaxonomy()
    assert tax.normalize_skill("Postgres") == "PostgreSQL"
    assert tax.normalize_skill("React.js") == "React"
    assert tax.normalize_skill("JS") == "JavaScript"
    assert tax.normalize_skill("nodejs") == "Node.js"

    assert tax.match_skill_in_text("C++", "Built low-latency trading engine in C++ and Python.")
    assert tax.match_skill_in_text(".NET", "Migrated legacy services to .NET Core microservices.")
    assert tax.match_skill_in_text("Node.js", "Created REST APIs with Node.js and Express.")
    # Java must NOT false-match JavaScript
    assert not tax.match_skill_in_text("Java", "Developed frontend apps using JavaScript and React.")


def test_demonstrated_vs_keyword_stuffer_evidence_and_coverage() -> None:
    jd = parse_job_description(
        """
        Backend Python Engineer

        Required Skills
        - Python
        """
    )

    demonstrated_resume = parse_resume_sections(
        "cand-demo",
        "demo.pdf",
        """
        Alice Strong

        Skills
        Python, FastAPI, Docker

        Experience
        Backend Engineer, TechCorp
        Jan 2022 - Jan 2025
        Built high-throughput Python microservices with FastAPI and Docker.
        """,
    )

    stuffer_resume = parse_resume_sections(
        "cand-stuffer",
        "stuffer.pdf",
        """
        Bob Stuffer

        Skills
        Python, FastAPI, React, Node.js, PostgreSQL, Docker, Kubernetes, AWS, GCP, Redis, MongoDB, PyTorch, TensorFlow, Java, TypeScript

        Experience
        Junior Developer, WebShop
        Jan 2023 - Jan 2025
        Maintained internal documentation and wrote basic SQL and Linux shell scripts.
        Built Docker containers for local staging.
        """,
    )

    demo_res = evaluate_candidate_evidence(jd, demonstrated_resume)
    stuffer_res = evaluate_candidate_evidence(jd, stuffer_resume)

    assert demo_res.evidence_items[0].strength == EvidenceStrength.demonstrated
    assert demo_res.evidence_items[0].score == 1.0
    assert demo_res.evidence_items[0].section == SectionType.experience
    assert "Python microservices" in demo_res.evidence_items[0].snippet
    assert demo_res.skill_score == pytest.approx(100.0)
    assert demo_res.evidence_coverage_score == pytest.approx(100.0)
    assert any("Verify Python:" in q for q in demo_res.interview_questions)

    assert stuffer_res.evidence_items[0].strength == EvidenceStrength.skills_only
    assert stuffer_res.evidence_items[0].score == 0.6
    assert stuffer_res.evidence_items[0].section == SectionType.skills
    assert stuffer_res.skill_score == pytest.approx(60.0)
    # Only Docker (1 of 15 claimed skills) is backed by experience/projects -> ~6.67%
    assert stuffer_res.evidence_coverage_score < 15.0


def test_transferable_credit_for_angular_and_mysql() -> None:
    jd = parse_job_description(
        """
        Full Stack Engineer

        Required Skills
        - React
        - PostgreSQL
        """
    )

    transfer_resume = parse_resume_sections(
        "cand-transfer",
        "transfer.pdf",
        """
        Clara Diaz

        Skills
        Angular, MySQL, TypeScript

        Experience
        Software Engineer, DataFlow
        Jan 2021 - Jan 2024
        Architected enterprise SPA dashboards using Angular and TypeScript.

        Projects
        Inventory Ledger
        Designed normalized MySQL schemas and query optimization for 5M rows.
        """,
    )

    res = evaluate_candidate_evidence(jd, transfer_resume)
    by_req = {item.requirement: item for item in res.evidence_items}

    assert by_req["React"].strength == EvidenceStrength.transferable
    assert by_req["React"].score == pytest.approx(0.6)
    assert "Angular -> React" in by_req["React"].transfer_note
    assert by_req["React"].section == SectionType.experience

    assert by_req["PostgreSQL"].strength == EvidenceStrength.transferable
    assert by_req["PostgreSQL"].score == pytest.approx(0.65)
    assert "MySQL -> PostgreSQL" in by_req["PostgreSQL"].transfer_note
    assert by_req["PostgreSQL"].section == SectionType.projects

    # Both mandatory (weight 2.0): (2*0.6 + 2*0.65) / 4 * 100 = 62.5
    assert res.skill_score == pytest.approx(62.5)


def test_weighted_scoring_and_missing_mandatory_interview_questions() -> None:
    jd = parse_job_description(
        """
        AI Platform Engineer

        Required Skills
        - Python
        - Kubernetes

        Nice to Have
        - Redis
        """
    )

    resume = parse_resume_sections(
        "cand-mix",
        "mix.pdf",
        """
        Devon Kim

        Skills
        Python, Redis

        Experience
        ML Engineer
        Jan 2022 - Jan 2025
        Implemented Python inference pipelines for NLP models.
        """,
    )

    res_1 = evaluate_candidate_evidence(jd, resume)
    res_2 = evaluate_candidate_evidence(jd, resume)
    assert res_1 == res_2

    # Python (mandatory, w=2): demonstrated = 1.0
    # Kubernetes (mandatory, w=2): missing = 0.0
    # Redis (preferred, w=1): skills_only = 0.6
    # Weighted score = 100 * (2*1.0 + 2*0.0 + 1*0.6) / (2+2+1) = 260 / 5 = 52.0
    assert res_1.skill_score == pytest.approx(52.0)
    assert any("Verify Python:" in q for q in res_1.interview_questions)
    assert any("Gap Probe (Kubernetes):" in q for q in res_1.interview_questions)
