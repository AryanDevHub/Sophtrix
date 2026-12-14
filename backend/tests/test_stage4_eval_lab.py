from __future__ import annotations

import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.evaluation.eval_lab import (
    DEFAULT_JD_PATH,
    DEFAULT_RESUMES_DIR,
    KEYWORD_STUFFER_FILENAME,
    run_evaluation,
)
from app.evidence.evidence_engine import evaluate_candidate_evidence
from app.extraction.section_extractor import (
    parse_job_description,
    parse_resume_sections,
)
from app.models.schemas import SectionType
from app.parsers.document_parser import extract_text_from_file


def test_all_15_synthetic_resumes_parse_cleanly() -> None:
    files = sorted(
        [
            p
            for p in DEFAULT_RESUMES_DIR.iterdir()
            if p.suffix.lower() in {".pdf", ".docx"}
        ]
    )
    assert len(files) == 15

    parsed_by_name = {}
    for path in files:
        text, doc_warnings = extract_text_from_file(path)
        assert len(text) > 50, f"Unexpectedly low text in {path.name}"
        assert doc_warnings == [], f"Unexpected doc warning in {path.name}: {doc_warnings}"

        parsed = parse_resume_sections(path.stem, path.name, text)
        assert parsed.candidate_name != ""
        parsed_by_name[path.name] = parsed

    # Two-column DOCX table resume must have extracted skills and experience
    tanya = parsed_by_name["11_tanya_sharma_two_column.docx"]
    assert "Python" in tanya.extracted_skills
    assert len(tanya.sections[SectionType.experience]) >= 1
    assert tanya.total_experience_years > 2.0

    # Date-anomaly resume must trigger overlapping/contradictory date warnings
    siddharth = parsed_by_name["10_siddharth_jain_date_anomaly.pdf"]
    assert any(
        "Overlapping" in w or "Contradictory" in w for w in siddharth.parse_warnings
    )


def test_keyword_stuffer_penalized_and_eval_lab_metrics() -> None:
    jd = parse_job_description(DEFAULT_JD_PATH.read_text(encoding="utf-8"))
    stuffer_path = DEFAULT_RESUMES_DIR / KEYWORD_STUFFER_FILENAME
    stuffer_text, _ = extract_text_from_file(stuffer_path)
    stuffer_parsed = parse_resume_sections(
        stuffer_path.stem, stuffer_path.name, stuffer_text
    )

    ev = evaluate_candidate_evidence(jd, stuffer_parsed)
    assert ev.evidence_coverage_score < 25.0

    report = run_evaluation()
    by_name = {s.strategy_name: s for s in report.strategies}
    sophtrix = by_name["Sophtrix Hybrid Matrix"]

    assert sophtrix.precision_at_3 >= 0.66
    assert sophtrix.ndcg_at_5 >= 0.80
    assert sophtrix.keyword_stuffer_trap_rate == 0.0
    assert KEYWORD_STUFFER_FILENAME not in sophtrix.ranked_files[:3]
