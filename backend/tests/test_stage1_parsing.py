from __future__ import annotations

import sys
from pathlib import Path

import docx
import pymupdf as fitz
import pytest

# Ensure backend/ is on sys.path so `app.*` imports resolve when running from repo root
BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.extraction.section_extractor import (
    parse_job_description,
    parse_resume_sections,
)
from app.models.schemas import (
    CandidateScoreBreakdown,
    EvidenceStrength,
    RequirementImportance,
    ScoringWeights,
    SectionType,
)
from app.parsers.document_parser import extract_text_from_file


def test_pdf_extraction_and_low_text_warning(tmp_path: Path) -> None:
    normal_pdf = tmp_path / "resume.pdf"
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text(
        (72, 72),
        "Alice Johnson\nExperience\nSenior Python Engineer\nJan 2021 - Dec 2024\nBuilt FastAPI services.",
    )
    doc.save(str(normal_pdf))
    doc.close()

    text, warnings = extract_text_from_file(normal_pdf)
    assert "Alice Johnson" in text
    assert "Built FastAPI services." in text
    assert warnings == []

    scanned_pdf = tmp_path / "scanned.pdf"
    empty_doc = fitz.open()
    empty_doc.new_page()
    empty_doc.save(str(scanned_pdf))
    empty_doc.close()

    low_text, low_warnings = extract_text_from_file(scanned_pdf)
    assert low_text == ""
    assert any("Low text content" in w for w in low_warnings)


def test_two_column_pdf_extraction_no_interleaving(tmp_path: Path) -> None:
    two_col_pdf = tmp_path / "two_col.pdf"
    doc = fitz.open()
    page = doc.new_page(width=612, height=792)

    # Full-width header
    page.insert_text((72, 60), "Riya Kapoor")
    # Left column (x=54..240)
    page.insert_text((54, 120), "Skills")
    page.insert_text((54, 145), "Python, FastAPI, PostgreSQL")
    page.insert_text((54, 180), "Education")
    page.insert_text((54, 205), "B.Tech CS, 2018 - 2022")

    # Right column (x=330..560) at overlapping y coordinates
    page.insert_text((330, 120), "Experience")
    page.insert_text((330, 145), "Backend Engineer, CloudNine")
    page.insert_text((330, 180), "Jan 2022 - Jan 2025")
    page.insert_text((330, 205), "Built FastAPI microservices.")

    doc.save(str(two_col_pdf))
    doc.close()

    text, warnings = extract_text_from_file(two_col_pdf)
    assert warnings == []

    # Left column must appear completely before Right column (no y-interleaving)
    skills_idx = text.index("Skills")
    edu_idx = text.index("B.Tech CS")
    exp_idx = text.index("Experience")
    built_idx = text.index("Built FastAPI microservices.")
    assert skills_idx < edu_idx < exp_idx < built_idx

    parsed = parse_resume_sections("cand-2col", "two_col.pdf", text)
    assert parsed.candidate_name == "Riya Kapoor"
    assert "Python" in parsed.extracted_skills
    assert any("Built FastAPI microservices." in s for s in parsed.sections[SectionType.experience])


def test_docx_extraction_paragraphs_and_tables(tmp_path: Path) -> None:
    docx_path = tmp_path / "candidate.docx"
    document = docx.Document()
    document.add_paragraph("Bob Smith")
    document.add_paragraph("Summary")
    document.add_paragraph("Backend engineer specializing in distributed Python systems.")

    table = document.add_table(rows=2, cols=2)
    table.cell(0, 0).text = "Skill"
    table.cell(0, 1).text = "Level"
    table.cell(1, 0).text = "Python, FastAPI, PostgreSQL"
    table.cell(1, 1).text = "Expert"
    document.save(str(docx_path))

    text, warnings = extract_text_from_file(docx_path)
    assert "Bob Smith" in text
    assert "Backend engineer specializing in distributed Python systems." in text
    assert "Python, FastAPI, PostgreSQL | Expert" in text
    assert warnings == []


def test_resume_section_splitting_and_reproducibility() -> None:
    raw_resume = """
    Elena Vance
    elena.vance@example.com | +1 555-010-2030

    Summary
    Staff ML & Backend Engineer focused on deterministic NLP pipelines.

    Skills
    Languages: Python, SQL, TypeScript
    Frameworks: FastAPI, PyTorch, scikit-learn

    Experience
    Senior Software Engineer, Acme AI
    Jan 2021 - Jan 2024
    - Built reproducible scoring pipelines.

    Projects
    Sophtrix Core
    - Designed evidence-grounded candidate matrix.

    Education
    B.S. Computer Science, State University
    2016 - 2020
    """

    parsed_1 = parse_resume_sections("cand-001", "elena.pdf", raw_resume)
    parsed_2 = parse_resume_sections("cand-001", "elena.pdf", raw_resume)

    assert parsed_1 == parsed_2
    assert parsed_1.candidate_name == "Elena Vance"
    assert len(parsed_1.sections[SectionType.summary]) == 1
    assert "Python" in parsed_1.extracted_skills
    assert "FastAPI" in parsed_1.extracted_skills
    assert any("Senior Software Engineer" in line for line in parsed_1.sections[SectionType.experience])
    assert any("Sophtrix Core" in line for line in parsed_1.sections[SectionType.projects])
    assert any("State University" in line for line in parsed_1.sections[SectionType.education])
    # Education 2016 - 2020 must NOT be counted as work experience
    assert parsed_1.total_experience_years == pytest.approx(3.0, abs=0.05)
    assert parsed_1.experience_confidence == "High"


def test_experience_present_overlapping_and_contradictory_dates() -> None:
    # Test Present + year-only range
    resume_present = """
    Marcus Lee

    Experience
    Lead Engineer
    Jan 2024 - Present
    """
    parsed_present = parse_resume_sections(
        "cand-002", "marcus.pdf", resume_present, reference_ym=(2026, 12)
    )
    # Jan 2024 to Dec 2026 -> 35 months = 2.92 years
    assert parsed_present.total_experience_years == pytest.approx(35 / 12.0, abs=0.02)
    assert parsed_present.experience_confidence == "High"

    # Test year-only range gives Medium confidence
    resume_year_only = """
    Marcus Lee

    Experience
    Engineer
    2020 - 2023
    """
    parsed_year = parse_resume_sections("cand-003", "marcus.pdf", resume_year_only)
    assert parsed_year.total_experience_years == pytest.approx(3.0, abs=0.01)
    assert parsed_year.experience_confidence == "Medium"

    # Test overlapping + contradictory dates
    resume_anomalies = """
    Jordan Patel

    Experience
    Role A
    Jan 2020 - Jan 2023
    Role B
    Jan 2021 - Jan 2024
    Role C
    2023 - 2020
    """
    parsed_anomalies = parse_resume_sections("cand-004", "jordan.pdf", resume_anomalies)
    # Merged Jan 2020 - Jan 2024 = 4.0 years (not 3 + 3 = 6)
    assert parsed_anomalies.total_experience_years == pytest.approx(4.0, abs=0.02)
    assert any("Overlapping" in w for w in parsed_anomalies.parse_warnings)
    assert any("Contradictory" in w for w in parsed_anomalies.parse_warnings)


def test_jd_mandatory_vs_preferred_classification() -> None:
    jd_text = """
    Senior Backend Engineer

    We are looking for an engineer with at least 4 years of experience in backend systems.

    Responsibilities
    - Design deterministic evaluation APIs
    - Maintain PostgreSQL schemas

    Required Skills
    - Python, FastAPI, PostgreSQL
    - Must have: Docker

    Nice to Have
    - Kubernetes, Redis
    - Preferred: PyTorch
    """

    parsed_jd = parse_job_description(jd_text)
    assert parsed_jd.role_title == "Senior Backend Engineer"
    assert parsed_jd.min_experience_years == pytest.approx(4.0)
    assert len(parsed_jd.responsibilities) == 2

    req_lower = {s.lower() for s in parsed_jd.required_skills}
    pref_lower = {s.lower() for s in parsed_jd.preferred_skills}

    assert {"python", "fastapi", "postgresql", "docker"}.issubset(req_lower)
    assert {"kubernetes", "redis", "pytorch"}.issubset(pref_lower)

    req_map = {r.skill.lower(): r for r in parsed_jd.requirements}
    assert req_map["python"].importance == RequirementImportance.mandatory
    assert req_map["python"].weight == 2.0
    assert req_map["kubernetes"].importance == RequirementImportance.preferred
    assert req_map["kubernetes"].weight == 1.0


def test_schema_defaults() -> None:
    weights = ScoringWeights()
    assert weights.skills == 0.45
    assert weights.semantic == 0.30
    assert weights.experience == 0.15
    assert weights.reranker == 0.10

    assert EvidenceStrength.demonstrated.value == 1.0
    assert EvidenceStrength.skills_only.value == 0.6
    assert EvidenceStrength.transferable.value == 0.5
    assert EvidenceStrength.missing.value == 0.0

    breakdown = CandidateScoreBreakdown(candidate_id="c1")
    assert breakdown.stability_label == "Stable"
    assert breakdown.stability_ranks == {}
    assert breakdown.interview_questions == []
    assert breakdown.parse_warnings == []
