from __future__ import annotations

import os
import sys
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List

ROOT_DIR = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT_DIR / "backend"
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database.db import (
    Base,
    CandidateApplicationRecord,
    CandidateRecord,
    InterviewScheduleRecord,
    ReviewHistoryRecord,
    ScreeningSessionRecord,
    SessionLocal,
    engine,
    save_screening_session,
)
from app.evidence.evidence_engine import SkillTaxonomy, evaluate_candidate_evidence
from app.extraction.section_extractor import (
    parse_job_description,
    parse_resume_sections,
)
from app.matching.reranker import compute_reranker_score
from app.matching.semantic_engine import compute_semantic_match
from app.models.schemas import ScoringWeights, SectionType
from app.parsers.document_parser import extract_text_from_file
from app.ranking.hybrid_ranker import (
    CachedCandidateComponents,
    compute_experience_score,
)

BENCHMARK_DIR = ROOT_DIR / "datasets" / "benchmark"
SAMPLE_JDS_DIR = BENCHMARK_DIR / "sample_jds"
SYNTHETIC_RESUMES_DIR = ROOT_DIR / "datasets" / "synthetic_resumes"

# Rich showcase metadata merged onto each parsed synthetic resume
# WITHOUT altering its Skills/Experience evidence profile for matching math.
RICH_PROFILES: Dict[str, Dict[str, Any]] = {
    "01_arjun_mehta_ideal_fit.pdf": {
        "email": "arjun.mehta@example.com",
        "phone": "+91 98201 11401",
        "location": "Bengaluru, India",
        "profile_links": [
            {"label": "GitHub", "url": "https://github.com/arjunmehta-dev"},
            {"label": "LinkedIn", "url": "https://linkedin.com/in/arjunmehta-backend"},
            {"label": "Portfolio", "url": "https://arjunmehta.dev"},
        ],
        "project_links": [
            {"title": "VectorPulse Search API", "label": "GitHub", "url": "https://github.com/arjunmehta-dev/vectorpulse"},
            {"title": "FastQueue Task Engine", "label": "GitHub", "url": "https://github.com/arjunmehta-dev/fastqueue"},
        ],
        "education": ["B.Tech in Computer Science & Engineering — NIT Surathkal (2016–2020) | CGPA: 8.9/10"],
        "achievements": [
            "Winner — CloudScale Distributed Systems Hackathon 2024 (1st of 180 teams)",
            "Reduced P95 search API latency by 48% across 12M indexed documents",
        ],
        "leadership": ["Mentored 4 junior backend engineers on FastAPI testing & PostgreSQL indexing"],
        "certifications": ["AWS Certified Solutions Architect – Associate (2023)"],
    },
    "02_priya_nair_strong_fit.docx": {
        "email": "priya.nair@example.com",
        "phone": "+91 98450 22310",
        "location": "Chennai, India",
        "profile_links": [
            {"label": "GitHub", "url": "https://github.com/priyanair-eng"},
            {"label": "LinkedIn", "url": "https://linkedin.com/in/priyanair-dev"},
        ],
        "project_links": [
            {"title": "DocRank Pipeline", "label": "GitHub", "url": "https://github.com/priyanair-eng/docrank"},
        ],
        "education": ["B.E. in Computer Science — Anna University (2016–2020) | CGPA: 8.7/10"],
        "achievements": [
            "Cut monthly AWS ECS compute spend by 31% through autoscaling right-sizing",
            "Finalist — Smart India Hackathon (Enterprise AI Track, 2020)",
        ],
        "leadership": ["Tech Lead for Internal Developer Experience Guild (14 engineers)"],
        "certifications": ["Docker Certified Associate (2023)"],
    },
    "03_rohan_das_project_heavy.pdf": {
        "email": "rohan.das@example.com",
        "phone": "+91 99012 33409",
        "location": "Hyderabad, India",
        "profile_links": [
            {"label": "GitHub", "url": "https://github.com/rohandas-ai"},
            {"label": "LinkedIn", "url": "https://linkedin.com/in/rohandas-ml"},
            {"label": "Codeforces", "url": "https://codeforces.com/profile/rohandas_cp"},
        ],
        "project_links": [
            {"title": "SemanticMatch Lab", "label": "GitHub", "url": "https://github.com/rohandas-ai/semantic-match-lab"},
            {"title": "PGVector Benchmark", "label": "GitHub", "url": "https://github.com/rohandas-ai/pgvector-bench"},
        ],
        "education": ["B.Tech in AI & Data Science — IIIT Hyderabad (2019–2023) | CGPA: 9.1/10"],
        "achievements": [
            "Open-source maintainer (1.4k+ GitHub stars on FastAPI RAG starter template)",
            "Codeforces Specialist (Max Rating: 1580)",
        ],
        "leadership": ["Coordinator, Campus Open Source Club (200+ active student contributors)"],
        "certifications": ["DeepLearning.AI Natural Language Processing Specialization"],
    },
    "04_vikram_rao_keyword_stuffer.pdf": {
        "email": "vikram.rao@example.com",
        "phone": "+91 97400 44120",
        "location": "Bengaluru, India",
        "profile_links": [
            {"label": "LinkedIn", "url": "https://linkedin.com/in/vikramrao-qa"},
        ],
        "project_links": [],
        "education": ["B.Sc. in Information Technology — Bangalore University (2016–2019)"],
        "achievements": ["Maintained 99% regression checklist completion rate across 18 quarterly releases"],
        "leadership": ["QA Release Coordinator for manual spreadsheet sign-off workflows"],
        "certifications": ["ISTQB Certified Tester Foundation Level (CTFL)"],
    },
    "05_sneha_kulkarni_transferable.docx": {
        "email": "sneha.kulkarni@example.com",
        "phone": "+91 98220 55801",
        "location": "Pune, India",
        "profile_links": [
            {"label": "GitHub", "url": "https://github.com/snehakulkarni"},
            {"label": "LinkedIn", "url": "https://linkedin.com/in/sneha-kulkarni-backend"},
        ],
        "project_links": [
            {"title": "CeleryFlow Scheduler", "label": "GitHub", "url": "https://github.com/snehakulkarni/celeryflow"},
        ],
        "education": ["B.E. in Information Technology — COEP Pune (2016–2020) | CGPA: 8.6/10"],
        "achievements": ["Migrated 22 Flask services to asynchronous Celery workers with zero downtime"],
        "leadership": ["Organizer — Women in Python Pune Meetup (600+ members)"],
        "certifications": ["Google Cloud Associate Cloud Engineer (2023)"],
    },
    "06_kabir_verma_semantic_no_skills.pdf": {
        "email": "kabir.verma@example.com",
        "phone": "+91 98111 66230",
        "location": "Gurugram, India",
        "profile_links": [
            {"label": "LinkedIn", "url": "https://linkedin.com/in/kabirverma-strategy"},
        ],
        "project_links": [],
        "education": ["MBA in Technology Management — MDI Gurgaon (2018–2020)"],
        "achievements": ["Authored 12 executive whitepapers on enterprise AI transformation"],
        "leadership": ["Chaired cross-functional AI steering committee across 3 business units"],
        "certifications": ["AI Product Strategy Executive Certificate"],
    },
    "07_ananya_sen_overqualified.pdf": {
        "email": "ananya.sen@example.com",
        "phone": "+91 98300 77912",
        "location": "Bengaluru, India",
        "profile_links": [
            {"label": "GitHub", "url": "https://github.com/ananyasen-arch"},
            {"label": "LinkedIn", "url": "https://linkedin.com/in/ananya-sen-principal"},
            {"label": "Portfolio", "url": "https://ananyasen.io"},
        ],
        "project_links": [
            {"title": "KubeScale Gateway", "label": "GitHub", "url": "https://github.com/ananyasen-arch/kubescale-gateway"},
        ],
        "education": ["M.Tech in Distributed Systems — IIT Bombay (2013–2015) | CGPA: 9.3/10"],
        "achievements": [
            "Scaled multi-region fintech API platform from 5K to 220K RPS",
            "Speaker at PyCon India 2024: Deterministic ML Evaluation at Scale",
        ],
        "leadership": ["Principal Architect overseeing 6 backend & platform squads (40+ engineers)"],
        "certifications": ["Certified Kubernetes Administrator (CKA)", "AWS Certified Solutions Architect – Professional"],
    },
    "08_dev_patel_junior.docx": {
        "email": "dev.patel@example.com",
        "phone": "+91 98980 88214",
        "location": "Ahmedabad, India",
        "profile_links": [
            {"label": "GitHub", "url": "https://github.com/devpatel-codes"},
            {"label": "LinkedIn", "url": "https://linkedin.com/in/devpatel-swe"},
            {"label": "LeetCode", "url": "https://leetcode.com/devpatel-codes"},
        ],
        "project_links": [
            {"title": "CampusPulse API", "label": "GitHub", "url": "https://github.com/devpatel-codes/campuspulse"},
        ],
        "education": ["B.Tech in Computer Engineering — DAIICT (2020–2024) | CGPA: 8.4/10"],
        "achievements": ["Solved 450+ DSA problems on LeetCode (Top 12% contest rating)"],
        "leadership": ["Backend Workshop Lead — Developer Student Club (2023–2024)"],
        "certifications": ["Meta Back-End Developer Professional Certificate"],
    },
    "09_meera_iyer_outdated_stack.pdf": {
        "email": "meera.iyer@example.com",
        "phone": "+91 98401 99103",
        "location": "Chennai, India",
        "profile_links": [
            {"label": "LinkedIn", "url": "https://linkedin.com/in/meeraiyer-dev"},
        ],
        "project_links": [],
        "education": ["B.E. in Computer Science — PSG College of Technology (2014–2018)"],
        "achievements": ["Maintained 99.9% uptime on legacy ERP portal serving 8,000 internal users"],
        "leadership": ["Senior Support Engineer mentoring 2 new PHP maintenance hires"],
        "certifications": ["Oracle Database SQL Certified Associate (2019)"],
    },
    "10_siddharth_jain_date_anomaly.pdf": {
        "email": "siddharth.jain@example.com",
        "phone": "+91 98290 10542",
        "location": "Jaipur, India",
        "profile_links": [
            {"label": "GitHub", "url": "https://github.com/sidjain-backend"},
            {"label": "LinkedIn", "url": "https://linkedin.com/in/siddharthjain-dev"},
        ],
        "project_links": [
            {"title": "AsyncMetrics Collector", "label": "GitHub", "url": "https://github.com/sidjain-backend/async-metrics"},
        ],
        "education": ["B.Tech in Computer Science — MNIT Jaipur (2017–2021) | CGPA: 8.3/10"],
        "achievements": ["Built real-time alerting API reducing incident triage time by 35%"],
        "leadership": ["Co-host of internal Backend Architecture Brown-Bag Sessions"],
        "certifications": ["HashiCorp Certified: Terraform Associate (2024)"],
    },
    "11_tanya_sharma_two_column.docx": {
        "email": "tanya.sharma@example.com",
        "phone": "+91 98104 11876",
        "location": "Noida, India",
        "profile_links": [
            {"label": "GitHub", "url": "https://github.com/tanyasharma-dev"},
            {"label": "LinkedIn", "url": "https://linkedin.com/in/tanya-sharma-eng"},
        ],
        "project_links": [
            {"title": "QueryGuard Profiler", "label": "GitHub", "url": "https://github.com/tanyasharma-dev/queryguard"},
        ],
        "education": ["B.Tech in Computer Science — DTU Delhi (2017–2021) | CGPA: 8.8/10"],
        "achievements": ["Recognized with Engineering Excellence Award Q2 2024 for zero-downtime DB migration"],
        "leadership": ["API Standards Committee Member overseeing OpenAPI contracts"],
        "certifications": ["AWS Certified Developer – Associate (2024)"],
    },
    "12_karthik_reddy_fullstack_react.pdf": {
        "email": "karthik.reddy@example.com",
        "phone": "+91 98490 12458",
        "location": "Hyderabad, India",
        "profile_links": [
            {"label": "GitHub", "url": "https://github.com/karthikreddy-fs"},
            {"label": "LinkedIn", "url": "https://linkedin.com/in/karthikreddy-fullstack"},
            {"label": "Portfolio", "url": "https://karthikreddy.dev"},
        ],
        "project_links": [
            {"title": "BoardFlow SaaS Workspace", "label": "Live Demo", "url": "https://boardflow.karthikreddy.dev"},
            {"title": "React + FastAPI Starter", "label": "GitHub", "url": "https://github.com/karthikreddy-fs/react-fastapi-kit"},
        ],
        "education": ["B.Tech in Software Engineering — VIT Vellore (2017–2021) | CGPA: 8.6/10"],
        "achievements": ["Shipped collaborative React + TypeScript analytics dashboard to 15K MAU"],
        "leadership": ["Frontend Chapter Lead driving TypeScript strict-mode adoption"],
        "certifications": ["Full-Stack Open (University of Helsinki)"],
    },
    "13_neha_gupta_data_engineer.docx": {
        "email": "neha.gupta@example.com",
        "phone": "+91 98230 13902",
        "location": "Pune, India",
        "profile_links": [
            {"label": "GitHub", "url": "https://github.com/nehagupta-data"},
            {"label": "LinkedIn", "url": "https://linkedin.com/in/neha-gupta-dataeng"},
        ],
        "project_links": [
            {"title": "Airflow Lakehouse Kit", "label": "GitHub", "url": "https://github.com/nehagupta-data/airflow-lakehouse"},
        ],
        "education": ["B.Tech in Data Science — PICT Pune (2016–2020) | CGPA: 9.0/10"],
        "achievements": ["Processed 1.8 TB/day event streams while lowering Spark EMR costs by 27%"],
        "leadership": ["Data Reliability Lead enforcing automated Great Expectations checks"],
        "certifications": ["AWS Certified Data Engineer – Associate (2024)"],
    },
    "14_amit_bose_frontend_only.pdf": {
        "email": "amit.bose@example.com",
        "phone": "+91 98310 14722",
        "location": "Kolkata, India",
        "profile_links": [
            {"label": "GitHub", "url": "https://github.com/amitbose-ui"},
            {"label": "LinkedIn", "url": "https://linkedin.com/in/amitbose-design"},
            {"label": "Portfolio", "url": "https://amitbose.design"},
        ],
        "project_links": [
            {"title": "Aurora UI Component Kit", "label": "GitHub", "url": "https://github.com/amitbose-ui/aurora-ui"},
        ],
        "education": ["B.Des in Interaction Design — IIT Guwahati (2016–2020) | CGPA: 8.5/10"],
        "achievements": ["Published open-source Tailwind + React design system (850+ stars)"],
        "leadership": ["Design Systems Lead bridging Figma tokens and React engineering"],
        "certifications": ["W3C Web Accessibility Specialist Course"],
    },
    "15_pooja_menon_minimalist.pdf": {
        "email": "pooja.menon@example.com",
        "phone": "+91 98470 15390",
        "location": "Kochi, India",
        "profile_links": [
            {"label": "GitHub", "url": "https://github.com/poojamenon-dev"},
            {"label": "LinkedIn", "url": "https://linkedin.com/in/pooja-menon-backend"},
        ],
        "project_links": [
            {"title": "EmbedSearch Engine", "label": "GitHub", "url": "https://github.com/poojamenon-dev/embedsearch"},
        ],
        "education": ["B.Tech in Computer Science — CUSAT Kochi (2017–2021) | CGPA: 8.9/10"],
        "achievements": ["Built high-density semantic search microservice with 99.95% SLA"],
        "leadership": ["Reviewer for backend RFC design documents across CoreAPI team"],
        "certifications": ["AWS Certified Cloud Practitioner (2023)"],
    },
}


def seed_showcase_database() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        # 1. Remove ALL old test screening data (preserve user accounts!)
        db.query(InterviewScheduleRecord).delete()
        db.query(ReviewHistoryRecord).delete()
        db.query(CandidateApplicationRecord).delete()
        db.query(CandidateRecord).delete()
        db.query(ScreeningSessionRecord).delete()
        db.commit()
        print("Cleared all previous sessions, candidates, applications, history, and schedules.")

        # 2. Load and enrich all 15 synthetic resumes once
        resume_files = sorted(
            p for p in SYNTHETIC_RESUMES_DIR.iterdir() if p.suffix.lower() in {".pdf", ".docx"}
        )
        print(f"Parsing & enriching {len(resume_files)} showcase resumes...")
        parsed_resumes = []
        for idx, fpath in enumerate(resume_files):
            raw_text, parse_warnings = extract_text_from_file(str(fpath))
            cid = f"cand_{idx + 1:02d}_{fpath.stem}"
            pr = parse_resume_sections(cid, fpath.name, raw_text)
            pr.parse_warnings = list(dict.fromkeys(parse_warnings + pr.parse_warnings))

            meta = RICH_PROFILES.get(fpath.name, {})
            if meta:
                pr.email = meta.get("email", pr.email)
                pr.phone = meta.get("phone", pr.phone)
                pr.location = meta.get("location", pr.location)
                pr.profile_links = meta.get("profile_links", pr.profile_links)
                pr.project_links = meta.get("project_links", pr.project_links)
                if meta.get("education"):
                    pr.sections[SectionType.education] = meta["education"]
                if meta.get("achievements"):
                    pr.sections[SectionType.achievements] = meta["achievements"]
                if meta.get("leadership"):
                    pr.sections[SectionType.leadership] = meta["leadership"]
                if meta.get("certifications"):
                    pr.sections[SectionType.certifications] = meta["certifications"]
            parsed_resumes.append(pr)

        # 3. Load all 5 distinct sample JDs (put Backend & AI Engineer LAST so it's the latest/default!)
        jd_paths = [
            SAMPLE_JDS_DIR / "04_frontend_engineer.txt",
            SAMPLE_JDS_DIR / "03_data_engineer.txt",
            SAMPLE_JDS_DIR / "02_fullstack_engineer.txt",
            SAMPLE_JDS_DIR / "05_ml_ai_engineer.txt",
            BENCHMARK_DIR / "sample_jd.txt",
        ]

        taxonomy = SkillTaxonomy()
        weights = ScoringWeights()
        base_time = datetime.now(timezone.utc) - timedelta(minutes=25)

        for jd_idx, jd_path in enumerate(jd_paths):
            jd_text = jd_path.read_text(encoding="utf-8")
            parsed_jd = parse_job_description(jd_text)
            jd_summary = f"{parsed_jd.role_title}\n" + "\n".join(parsed_jd.responsibilities)
            session_id = f"demo-{jd_idx + 1:02d}-{uuid.uuid4().hex[:6]}"
            print(f"\nScoring session [{jd_idx + 1}/5]: {parsed_jd.role_title} ({session_id})")

            candidates_payload = []
            for pr in parsed_resumes:
                ev = evaluate_candidate_evidence(parsed_jd, pr, taxonomy)
                sem = compute_semantic_match(parsed_jd, pr)
                exp_score = compute_experience_score(
                    pr.total_experience_years, parsed_jd.min_experience_years
                )
                exp_summary = "\n".join(
                    pr.sections.get(SectionType.experience, [])
                    + pr.sections.get(SectionType.projects, [])
                )
                rerank_score = compute_reranker_score(jd_summary, exp_summary, enabled=True)
                cached = {
                    "candidate_id": pr.candidate_id,
                    "candidate_name": pr.candidate_name,
                    "file_name": pr.file_name,
                    "skill_score": ev.skill_score,
                    "semantic_score": sem.semantic_score,
                    "experience_score": exp_score,
                    "reranker_score": rerank_score,
                    "evidence_coverage_score": ev.evidence_coverage_score,
                    "evidence_items": [i.model_dump(mode="json") for i in ev.evidence_items],
                    "interview_questions": ev.interview_questions,
                    "parse_warnings": pr.parse_warnings,
                }
                candidates_payload.append(
                    {
                        "candidate_id": pr.candidate_id,
                        "candidate_name": pr.candidate_name,
                        "file_name": pr.file_name,
                        "total_experience_years": pr.total_experience_years,
                        "experience_confidence": pr.experience_confidence,
                        "parsed_resume": pr.model_dump(mode="json"),
                        "cached_components": cached,
                    }
                )

            save_screening_session(
                db=db,
                session_id=session_id,
                role_title=parsed_jd.role_title,
                parsed_jd_dict=parsed_jd.model_dump(mode="json"),
                weights_dict=weights.model_dump(mode="json"),
                candidates_payload=candidates_payload,
            )

            # Stamp sequential timestamps so Senior/Mid Backend & AI Engineer is latest
            rec = (
                db.query(ScreeningSessionRecord)
                .filter(ScreeningSessionRecord.id == session_id)
                .first()
            )
            if rec:
                rec.created_at = base_time + timedelta(minutes=jd_idx * 5)
                db.commit()

        print("\nDONE! Seeded 5 curated showcase JD sessions x 15 rich candidates = 75 records.")
    finally:
        db.close()


if __name__ == "__main__":
    seed_showcase_database()
