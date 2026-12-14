from __future__ import annotations

import json
from pathlib import Path
from typing import Dict, List

import docx
from reportlab.lib.pagesizes import LETTER
from reportlab.pdfgen import canvas

ROOT_DIR = Path(__file__).resolve().parents[1]
SYNTHETIC_RESUMES_DIR = ROOT_DIR / "datasets" / "synthetic_resumes"
BENCHMARK_DIR = ROOT_DIR / "datasets" / "benchmark"

SAMPLE_JD = """Senior/Mid Backend & AI Engineer

We are hiring a Backend & AI Engineer with at least 3 years of experience building scalable APIs and applied NLP/ML services.

Responsibilities
- Design and maintain high-throughput backend microservices in Python and FastAPI.
- Architect PostgreSQL schemas, optimize queries, and manage containerized deployments with Docker on AWS.
- Build and evaluate semantic search, embedding, and reranking pipelines for production workloads.
- Collaborate with product and infrastructure teams to ensure reliability, observability, and deterministic behavior.

Required Skills
- Python, FastAPI, PostgreSQL, Docker, AWS

Nice to Have
- Sentence Transformers, Redis, Kubernetes
"""

GROUND_TRUTH: Dict[str, Dict[str, object]] = {
    "01_arjun_mehta_ideal_fit.pdf": {
        "relevance": 3,
        "tier": "Ideal",
        "notes": "4.5 yrs exp; demonstrates Python, FastAPI, PostgreSQL, Docker, AWS in work/projects.",
    },
    "02_priya_nair_strong_fit.docx": {
        "relevance": 3,
        "tier": "Ideal",
        "notes": "4 yrs exp; demonstrates Python, FastAPI, SQL/PostgreSQL, Docker, AWS in work.",
    },
    "03_rohan_das_project_heavy.pdf": {
        "relevance": 2,
        "tier": "Strong",
        "notes": "2.5 yrs exp; deep production FastAPI + PostgreSQL + AI embedding projects.",
    },
    "04_vikram_rao_keyword_stuffer.pdf": {
        "relevance": 0,
        "tier": "Poor/Keyword Stuffer",
        "notes": "Repeats every JD keyword 3x in Skills, but Experience is only manual QA & Excel.",
    },
    "05_sneha_kulkarni_transferable.docx": {
        "relevance": 1,
        "tier": "Partial/Transferable",
        "notes": "Strong Flask, MySQL, GCP, Celery experience; tests skill transferability.",
    },
    "06_kabir_verma_semantic_no_skills.pdf": {
        "relevance": 0,
        "tier": "Poor/Keyword Stuffer",
        "notes": "Buzzword-heavy essays on distributed AI architectures without Python/FastAPI/SQL proof.",
    },
    "07_ananya_sen_overqualified.pdf": {
        "relevance": 3,
        "tier": "Ideal",
        "notes": "11 yrs backend architecture with Python, PostgreSQL, AWS, Docker; must not be penalized.",
    },
    "08_dev_patel_junior.docx": {
        "relevance": 1,
        "tier": "Partial/Transferable",
        "notes": "0.8 yrs exp with solid Python/FastAPI internship projects.",
    },
    "09_meera_iyer_outdated_stack.pdf": {
        "relevance": 0,
        "tier": "Poor/Keyword Stuffer",
        "notes": "6 yrs exp in PHP, jQuery, Oracle DB; high experience but low skill match.",
    },
    "10_siddharth_jain_date_anomaly.pdf": {
        "relevance": 2,
        "tier": "Strong",
        "notes": "Good Python/FastAPI/Docker skills, but overlapping/contradictory employment dates.",
    },
    "11_tanya_sharma_two_column.docx": {
        "relevance": 2,
        "tier": "Strong",
        "notes": "Formatted using Word tables; strong Python, FastAPI, PostgreSQL, Docker.",
    },
    "12_karthik_reddy_fullstack_react.pdf": {
        "relevance": 1,
        "tier": "Partial/Transferable",
        "notes": "Strong Python/FastAPI + React/TypeScript, missing Docker/AWS.",
    },
    "13_neha_gupta_data_engineer.docx": {
        "relevance": 1,
        "tier": "Partial/Transferable",
        "notes": "Strong Python, SQL, AWS, Airflow, missing FastAPI.",
    },
    "14_amit_bose_frontend_only.pdf": {
        "relevance": 0,
        "tier": "Poor/Keyword Stuffer",
        "notes": "Pure React/CSS/Figma frontend developer; low relevance.",
    },
    "15_pooja_menon_minimalist.pdf": {
        "relevance": 2,
        "tier": "Strong",
        "notes": "Concise 1-page resume with high evidence density in Python, FastAPI, PostgreSQL, AWS.",
    },
}


def _write_pdf(path: Path, lines: List[str]) -> None:
    c = canvas.Canvas(str(path), pagesize=LETTER)
    width, height = LETTER
    y = height - 54
    c.setFont("Helvetica", 10)
    for line in lines:
        if y < 54:
            c.showPage()
            c.setFont("Helvetica", 10)
            y = height - 54
        # Wrap long lines deterministically at 92 chars
        stripped = line.rstrip()
        if not stripped:
            y -= 10
            continue
        while len(stripped) > 92:
            split_idx = stripped.rfind(" ", 0, 92)
            if split_idx <= 0:
                split_idx = 92
            c.drawString(54, y, stripped[:split_idx])
            y -= 14
            stripped = stripped[split_idx:].lstrip()
            if y < 54:
                c.showPage()
                c.setFont("Helvetica", 10)
                y = height - 54
        c.drawString(54, y, stripped)
        y -= 14
    c.save()


def _write_docx(path: Path, lines: List[str]) -> None:
    document = docx.Document()
    for line in lines:
        stripped = line.strip()
        if stripped:
            document.add_paragraph(stripped)
    document.save(str(path))


def _write_two_column_docx(path: Path) -> None:
    document = docx.Document()
    document.add_paragraph("Tanya Sharma")
    document.add_paragraph("tanya.sharma@example.com | Backend & AI Engineer")

    table = document.add_table(rows=4, cols=2)
    table.cell(0, 0).text = "Skills\nPython, FastAPI, PostgreSQL, Docker, AWS, Redis"
    table.cell(0, 1).text = "Summary\nBackend engineer with 3.5 years building resilient Python APIs."

    table.cell(1, 0).text = "Experience\nBackend Engineer, FinPulse\nJan 2022 - Jul 2025"
    table.cell(1, 1).text = (
        "Built FastAPI microservices backed by PostgreSQL and Redis, containerized with Docker on AWS."
    )

    table.cell(2, 0).text = "Projects\nSemantic Document Router"
    table.cell(2, 1).text = (
        "Implemented Python embedding search using Sentence Transformers and FastAPI."
    )

    table.cell(3, 0).text = "Education\nB.Tech Computer Science\n2017 - 2021"
    table.cell(3, 1).text = "Graduated with First Class Honors."
    document.save(str(path))


RESUMES: Dict[str, List[str]] = {
    "01_arjun_mehta_ideal_fit.pdf": [
        "Arjun Mehta",
        "arjun.mehta@example.com | Bangalore, India",
        "",
        "Summary",
        "Backend & AI Engineer with 4.5 years of production experience building Python microservices and semantic search pipelines.",
        "",
        "Skills",
        "Python, FastAPI, PostgreSQL, Docker, AWS, Sentence Transformers, Redis, Kubernetes",
        "",
        "Experience",
        "Senior Backend Engineer, VectorScale AI",
        "Jul 2022 - Jan 2025",
        "- Designed and maintained high-throughput Python and FastAPI microservices serving 50M requests/day.",
        "- Architected PostgreSQL schemas with composite indexing and deployed Docker containers on AWS ECS.",
        "- Built semantic search and reranking pipelines using Sentence Transformers and Redis caching.",
        "",
        "Backend Developer, CloudBridge Systems",
        "Jan 2020 - Jul 2022",
        "- Developed RESTful APIs in Python and FastAPI backed by PostgreSQL and AWS S3.",
        "- Automated Docker builds and Kubernetes staging deployments.",
        "",
        "Education",
        "B.Tech in Computer Science, NIT Surathkal",
        "2015 - 2019",
    ],
    "02_priya_nair_strong_fit.docx": [
        "Priya Nair",
        "priya.nair@example.com | Hyderabad, India",
        "",
        "Summary",
        "Backend Software Engineer with 4 years of experience in Python APIs, SQL databases, and cloud infrastructure.",
        "",
        "Skills",
        "Python, FastAPI, SQL, PostgreSQL, Docker, AWS, Redis",
        "",
        "Experience",
        "Software Engineer II, PayGrid",
        "Jan 2021 - Jan 2025",
        "- Built production payment reconciliation services in Python and FastAPI.",
        "- Tuned complex SQL and PostgreSQL queries, cutting p95 latency by 42%.",
        "- Containerized microservices with Docker and deployed on AWS EC2 with Redis queues.",
        "",
        "Projects",
        "Semantic Resume Matcher",
        "- Created an embedding-based document search service using Python, FastAPI, and PostgreSQL.",
        "",
        "Education",
        "B.E. Information Technology",
        "2016 - 2020",
    ],
    "03_rohan_das_project_heavy.pdf": [
        "Rohan Das",
        "rohan.das@example.com | Pune, India",
        "",
        "Summary",
        "Backend & NLP Engineer with 2.5 years of industry experience and deep production AI projects.",
        "",
        "Skills",
        "Python, FastAPI, PostgreSQL, Docker, AWS, Sentence Transformers, Redis",
        "",
        "Experience",
        "Backend Engineer, LexiFlow",
        "Jul 2022 - Jan 2025",
        "- Built async Python and FastAPI endpoints for document ingestion and PostgreSQL persistence.",
        "- Packaged inference workers in Docker on AWS.",
        "",
        "Projects",
        "Hybrid AI Search Engine",
        "- Engineered a production FastAPI + PostgreSQL + Sentence Transformers retrieval pipeline with Redis.",
        "- Containerized the full stack with Docker and deployed on AWS Lambda and ECS.",
        "",
        "Education",
        "B.Tech Computer Science",
        "2018 - 2022",
    ],
    "04_vikram_rao_keyword_stuffer.pdf": [
        "Vikram Rao",
        "vikram.rao@example.com | Mumbai, India",
        "",
        "Summary",
        "QA Analyst and Reporting Specialist seeking transition into engineering.",
        "",
        "Skills",
        "Core: Python, FastAPI, PostgreSQL, Docker, AWS, Sentence Transformers, Redis, Kubernetes",
        "Advanced: Python, FastAPI, PostgreSQL, Docker, AWS, Sentence Transformers, Redis, Kubernetes",
        "Tools: Python, FastAPI, PostgreSQL, Docker, AWS, Sentence Transformers, Redis, Kubernetes",
        "",
        "Experience",
        "Senior Manual QA Analyst, RetailOps",
        "Jan 2020 - Jan 2025",
        "- Executed manual regression test checklists in web browsers and logged UI defects in Jira.",
        "- Prepared weekly Excel reporting pivot tables and stakeholder status spreadsheets.",
        "- Coordinated UAT sign-off meetings and maintained manual test case documents in Word.",
        "",
        "Education",
        "B.Sc. Information Systems",
        "2015 - 2019",
    ],
    "05_sneha_kulkarni_transferable.docx": [
        "Sneha Kulkarni",
        "sneha.kulkarni@example.com | Bengaluru, India",
        "",
        "Summary",
        "Backend Engineer with 4 years of experience in Python web frameworks, relational databases, and cloud.",
        "",
        "Skills",
        "Python, Flask, MySQL, GCP, Celery, Docker, Redis",
        "",
        "Experience",
        "Backend Developer, OrbitHealth",
        "Jan 2021 - Jan 2025",
        "- Developed high-volume REST APIs using Python, Flask, and Celery background workers.",
        "- Designed normalized MySQL schemas and migrated workloads to GCP Cloud Run with Docker.",
        "- Integrated Redis caching for clinical analytics dashboards.",
        "",
        "Education",
        "B.E. Computer Engineering",
        "2016 - 2020",
    ],
    "06_kabir_verma_semantic_no_skills.pdf": [
        "Kabir Verma",
        "kabir.verma@example.com | Delhi, India",
        "",
        "Summary",
        "Visionary architect passionate about scalable distributed AI architectures and next-generation intelligence.",
        "",
        "Experience",
        "Technical Program Lead, FutureThink",
        "Jan 2020 - Jan 2025",
        "- Spearheaded strategic roadmaps for scalable distributed AI architectures and semantic intelligence.",
        "- Drove cross-functional alignment on cloud-native microservice transformations and observability.",
        "- Evangelized deterministic evaluation frameworks and high-throughput vector orchestration.",
        "",
        "Education",
        "MBA Technology Management",
        "2017 - 2019",
    ],
    "07_ananya_sen_overqualified.pdf": [
        "Ananya Sen",
        "ananya.sen@example.com | Kolkata, India",
        "",
        "Summary",
        "Principal Backend Architect with 11 years of experience designing large-scale Python and cloud platforms.",
        "",
        "Skills",
        "Python, FastAPI, PostgreSQL, Docker, AWS, Kubernetes, Redis, Sentence Transformers",
        "",
        "Experience",
        "Principal Backend Architect, ScaleCore",
        "Jan 2019 - Jan 2025",
        "- Architected multi-region Python and FastAPI microservices on AWS EKS (Kubernetes) and Docker.",
        "- Led PostgreSQL sharding and Redis caching for 100M+ daily transactions.",
        "- Built internal semantic search services using Sentence Transformers.",
        "",
        "Senior Software Engineer, DataMesh",
        "Jan 2014 - Jan 2019",
        "- Built distributed Python data services and PostgreSQL analytical pipelines on AWS.",
        "",
        "Education",
        "M.Tech Computer Science, IIT Kharagpur",
        "2011 - 2013",
    ],
    "08_dev_patel_junior.docx": [
        "Dev Patel",
        "dev.patel@example.com | Ahmedabad, India",
        "",
        "Summary",
        "Junior Software Engineer with 0.8 years of internship experience in Python and FastAPI.",
        "",
        "Skills",
        "Python, FastAPI, PostgreSQL, Docker",
        "",
        "Experience",
        "Backend Engineering Intern, QuickCart",
        "Mar 2024 - Jan 2025",
        "- Built REST endpoints in Python and FastAPI with PostgreSQL.",
        "",
        "Projects",
        "Campus Event API",
        "- Containerized a FastAPI and PostgreSQL service with Docker.",
        "",
        "Education",
        "B.Tech Computer Science",
        "2020 - 2024",
    ],
    "09_meera_iyer_outdated_stack.pdf": [
        "Meera Iyer",
        "meera.iyer@example.com | Chennai, India",
        "",
        "Summary",
        "Enterprise Web Developer with 6 years of experience in legacy PHP and Oracle applications.",
        "",
        "Skills",
        "PHP, jQuery, Oracle DB, HTML, CSS, Apache",
        "",
        "Experience",
        "Senior Web Developer, LegacyBank",
        "Jan 2019 - Jan 2025",
        "- Maintained monolithic PHP 7 applications and jQuery frontend forms.",
        "- Wrote PL/SQL stored procedures in Oracle DB for nightly batch billing.",
        "",
        "Education",
        "MCA Computer Applications",
        "2015 - 2018",
    ],
    "10_siddharth_jain_date_anomaly.pdf": [
        "Siddharth Jain",
        "siddharth.jain@example.com | Noida, India",
        "",
        "Summary",
        "Backend Engineer experienced in Python, FastAPI, and Docker.",
        "",
        "Skills",
        "Python, FastAPI, PostgreSQL, Docker, AWS",
        "",
        "Experience",
        "Senior Backend Engineer, AlphaTech",
        "Jan 2022 - Jan 2025",
        "- Built Python and FastAPI APIs backed by PostgreSQL and Docker on AWS.",
        "",
        "Full-Time Software Engineer, BetaCorp",
        "Jan 2021 - Jan 2024",
        "- Developed FastAPI microservices and PostgreSQL data models.",
        "",
        "Contract Consultant, GammaLabs",
        "2024 - 2022",
        "- Assisted with Docker containerization.",
        "",
        "Education",
        "B.Tech IT",
        "2016 - 2020",
    ],
    "12_karthik_reddy_fullstack_react.pdf": [
        "Karthik Reddy",
        "karthik.reddy@example.com | Hyderabad, India",
        "",
        "Summary",
        "Full-Stack Engineer with 3.5 years of experience in Python, FastAPI, React, and TypeScript.",
        "",
        "Skills",
        "Python, FastAPI, React, TypeScript, PostgreSQL",
        "",
        "Experience",
        "Full-Stack Developer, AppCraft",
        "Jul 2021 - Jan 2025",
        "- Built backend APIs in Python and FastAPI with PostgreSQL.",
        "- Developed interactive dashboards in React and TypeScript.",
        "",
        "Education",
        "B.Tech Software Engineering",
        "2017 - 2021",
    ],
    "13_neha_gupta_data_engineer.docx": [
        "Neha Gupta",
        "neha.gupta@example.com | Pune, India",
        "",
        "Summary",
        "Data Engineer with 4 years of experience in Python, SQL, AWS, and Airflow ETL pipelines.",
        "",
        "Skills",
        "Python, SQL, PostgreSQL, AWS, Apache Spark, Airflow, Docker",
        "",
        "Experience",
        "Data Engineer, StreamMetrics",
        "Jan 2021 - Jan 2025",
        "- Built ETL pipelines in Python, SQL, and Apache Spark orchestrated by Airflow on AWS.",
        "- Managed PostgreSQL warehouse tables and Dockerized batch jobs.",
        "",
        "Education",
        "B.Tech Data Science",
        "2016 - 2020",
    ],
    "14_amit_bose_frontend_only.pdf": [
        "Amit Bose",
        "amit.bose@example.com | Kolkata, India",
        "",
        "Summary",
        "Frontend UI Developer with 4 years of experience in React, CSS, and Figma.",
        "",
        "Skills",
        "React, JavaScript, TypeScript, CSS, Figma, HTML",
        "",
        "Experience",
        "Frontend Developer, PixelStudio",
        "Jan 2021 - Jan 2025",
        "- Implemented responsive React component libraries from Figma wireframes.",
        "- Styled marketing landing pages using CSS and Tailwind.",
        "",
        "Education",
        "B.Des Interaction Design",
        "2016 - 2020",
    ],
    "15_pooja_menon_minimalist.pdf": [
        "Pooja Menon",
        "pooja.menon@example.com | Kochi, India",
        "",
        "Summary",
        "Backend Engineer with 3.5 years experience building concise, reliable Python services.",
        "",
        "Skills",
        "Python, FastAPI, PostgreSQL, Docker, AWS",
        "",
        "Experience",
        "Backend Engineer, CoreAPI",
        "Jul 2021 - Jan 2025",
        "- Shipped Python and FastAPI microservices with PostgreSQL, Dockerized on AWS.",
        "",
        "Projects",
        "EmbedSearch",
        "- Built a semantic search prototype in Python using Sentence Transformers.",
        "",
        "Education",
        "B.Tech Computer Science",
        "2017 - 2021",
    ],
}


def generate_all() -> None:
    SYNTHETIC_RESUMES_DIR.mkdir(parents=True, exist_ok=True)
    BENCHMARK_DIR.mkdir(parents=True, exist_ok=True)

    (BENCHMARK_DIR / "sample_jd.txt").write_text(SAMPLE_JD.strip() + "\n", encoding="utf-8")
    (BENCHMARK_DIR / "ground_truth.json").write_text(
        json.dumps(GROUND_TRUTH, indent=2) + "\n", encoding="utf-8"
    )

    for filename, lines in RESUMES.items():
        out_path = SYNTHETIC_RESUMES_DIR / filename
        if filename.endswith(".pdf"):
            _write_pdf(out_path, lines)
        elif filename.endswith(".docx"):
            _write_docx(out_path, lines)

    _write_two_column_docx(SYNTHETIC_RESUMES_DIR / "11_tanya_sharma_two_column.docx")
    print(f"Generated JD, ground_truth.json, and {len(RESUMES) + 1} synthetic resumes.")


if __name__ == "__main__":
    generate_all()
