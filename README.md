<div align="center">
  <img src="frontend/public/sophtrix-logo.png" alt="Sophtrix Logo" width="88" />
  <h1>Sophtrix</h1>
  <p><strong>Explainable AI for evidence-grounded candidate evaluation.</strong></p>
  <p>
    An auditable, local-first hybrid resume evaluation, ranking stability, and recruiter decision-support platform built with FastAPI, Sentence Transformers, Cross-Encoder reranking, and an Aurora Glass React workspace.
  </p>

  ![Python 3.13+](https://img.shields.io/badge/Python-3.13%2B-3776AB?style=flat-square&logo=python&logoColor=white)
  ![FastAPI](https://img.shields.io/badge/FastAPI-Backend-009688?style=flat-square&logo=fastapi&logoColor=white)
  ![React 18.3](https://img.shields.io/badge/React-18.3.1-61DAFB?style=flat-square&logo=react&logoColor=black)
  ![TypeScript 5.6](https://img.shields.io/badge/TypeScript-5.6.3-3178C6?style=flat-square&logo=typescript&logoColor=white)
  ![Tailwind CSS 3.4](https://img.shields.io/badge/Tailwind_CSS-3.4.17-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
  ![Framer Motion](https://img.shields.io/badge/Framer_Motion-Animated-FF0055?style=flat-square&logo=framer&logoColor=white)
  ![License: MIT](https://img.shields.io/badge/License-MIT-green?style=flat-square)
</div>

> **Live Backend Health Check:** [`https://sophtrix.onrender.com/health`](https://sophtrix.onrender.com/health) · **Repository:** [`AryanDevHub/Sophtrix`](https://github.com/AryanDevHub/Sophtrix)

### Assignment Module Mapping (Quick Reviewer Index)

| Assignment Module / Requirement | How Sophtrix Satisfies It |
| :--- | :--- |
| **Module 1: JD Input** | Paste text or upload `.pdf`/`.docx`/`.txt` via `POST /api/jd/analyze`; extracts role title, `min_experience_years`, mandatory vs. preferred skills, responsibilities, and unrealistic-JD warnings. |
| **Module 2: Batch Resume Upload (10+)** | Batch upload `.pdf` and `.docx` resumes via `POST /api/screen/batch` (or 1-click **15-Resume Benchmark Demo**); column-aware PyMuPDF + Word table extraction + date anomaly warnings. |
| **Module 3: AI Resume Matching** | Hybrid `0–100` score combining **Structured Evidence (`1.0x / 0.6x / Transferable / 0.0x`)**, **`BAAI/bge-base-en-v1.5` semantic similarity** (`Skills` section excluded), **experience sufficiency** (no overqualification penalty), and **optional Cross-Encoder reranking**. |
| **Module 4: Candidate Ranking Dashboard** | Switchable **Table View** (`Rank`, `Candidate`, `Experience`, `Match %`, `Mandatory`, `Matched Skills`, `Missing Skills`) and **Cards View**, with live presets, filters, sorting, and CSV export. |
| **Module 5: Candidate-Level Analysis** | 6-tab **Candidate Intelligence Dossier** showing extracted sections, exact supporting quotes, missing skills, experience comparison, stability ranks, counterfactual boosts, and interview questions. |
| **Bonus: Auth, Guest Mode & Copilot** | Salted `scrypt` **Sign In / Create Account** + 1-click **Enter as Guest** for instant evaluator access, **Blind Screening**, `.ics` interview scheduling, and citation-verified **Ask Sophtrix** copilot. |

---

## Table of Contents

1. [Overview](#1-overview)
2. [Screenshots & Live Workspace](#2-screenshots--live-workspace)
3. [Key Features](#3-key-features)
4. [How Sophtrix Works](#4-how-sophtrix-works)
5. [Matching Algorithm](#5-matching-algorithm)
6. [Evidence Coverage](#6-evidence-coverage)
7. [Mandatory Requirements and Explainability](#7-mandatory-requirements-and-explainability)
8. [Ranking Stability and Counterfactual Analysis](#8-ranking-stability-and-counterfactual-analysis)
9. [System Architecture](#9-system-architecture)
10. [Technology Stack](#10-technology-stack)
11. [Repository Structure](#11-repository-structure)
12. [Installation and Configuration](#12-installation-and-configuration)
13. [API Documentation](#13-api-documentation)
14. [Testing](#14-testing)
15. [Privacy, Fairness and Limitations](#15-privacy-fairness-and-limitations)
16. [Benchmarking](#16-benchmarking)
17. [Roadmap](#17-roadmap)
18. [Contributing](#18-contributing)
19. [License](#19-license)
20. [Acknowledgements](#20-acknowledgements)

---

## 1. Overview

**Sophtrix** (*Sophia + Matrix*) is a recruiter decision-support platform that evaluates resumes against a Job Description (JD) using verifiable, section-aware evidence rather than opaque percentage scores.

### The Problem with Conventional Matching
Traditional Applicant Tracking Systems (ATS) and naive AI wrappers typically fail in two opposite ways:
- **Keyword / Boolean / TF-IDF matchers** treat every occurrence of a term equally—rewarding candidates who stuff buzzwords into a `Skills` section without demonstrating execution in `Experience` or `Projects`.
- **Opaque LLM or uncalibrated embedding wrappers** produce unstable scores with no deterministic audit trail explaining *why* Candidate A ranked above Candidate B or which mandatory requirements are missing.

### The Sophtrix Approach
Sophtrix separates candidate evaluation into four auditable, independently inspectable signals: **Structured Skill Evidence**, **Semantic Alignment**, **Experience Sufficiency**, and **Cross-Encoder Pairwise Relevance**.

> **Core Differentiator:** Sophtrix does not treat every resume keyword as equivalent evidence. Every JD requirement is classified into **Demonstrated** (`1.0x`), **Skills-Only** (`0.6x`), **Transferable** (configured taxonomy credit), or **Missing** (`0.0x`), and every positive match is anchored to an exact quote from the parsed resume.

Intended users include technical recruiters, hiring managers, and engineering teams who need transparent, reproducible shortlisting with human-in-the-loop oversight.

---

## 2. Screenshots & Live Workspace

No static UI screenshots are currently committed to the repository. All workspace views can be inspected live on `http://localhost:5173` after starting the local development servers and clicking **Load 15-Resume Demo** (or uploading a custom JD and resume batch):

| Workspace Surface | Implemented Capabilities |
| :--- | :--- |
| **Hiring Workspace (Eclipse Dark & Aurora Light)** | 4 KPI summary cards, horizontal pipeline funnel (`All`, `To Review`, `Shortlisted`, `Scheduled`, `On Hold`), collapsible floating glass sidebar, filter & preset rail, and candidate cards with independent mandatory badges. |
| **Candidate Intelligence Dossier** | 6-tab slide-over dossier (`Executive Summary`, `Skills & Requirements`, `Evidence & Resume`, `Experience Analysis`, `Ranking Stability`, `Advanced Scoring`) with inline experience-year override and audit trail. |
| **Compare Candidates** | Side-by-side matrix for 2–4 selected candidates with Recharts grouped bar chart, 4-axis signal radar chart, and preset rank-shift table. |
| **Advanced Analytics** | Consolidates **Algorithm Evaluation Lab** (synthetic benchmark comparison), **JD Intelligence & Requirements** (synchronized Mandatory/Preferred/Off toggles), and **Session Stability Diagnostics**. |
| **Ask Sophtrix Copilot** | Slide-over AI assistant with suggested prompts, score comparison tables, clickable verified resume citations, and 3-tier offline fallback. |

---

## 3. Key Features

### Job Description Management
- Accepts pasted JD text or `.pdf` / `.docx` / `.txt` uploads via `POST /api/jd/analyze`.
- Deterministically extracts role title, minimum required experience years, responsibilities, and skills classified into **Mandatory** (`weight = 2.0`) vs. **Preferred** (`weight = 1.0`) using section headers and cue words.
- Flags unrealistic JDs (e.g., excessive unrelated core stacks paired with low minimum experience) via `jd_warnings`.

### Batch Resume Processing
- Extracts text from `.pdf` (PyMuPDF `fitz` with column-aware block sorting and link annotation extraction) and `.docx` (`python-docx` paragraphs and layout tables).
- Parses candidate name, contact details, profile/project URLs, `Summary`, `Skills`, `Experience`, `Projects`, `Education`, `Achievements`, `Leadership`, and `Certifications`.
- Computes `total_experience_years`, assigns `experience_confidence` (`High`, `Medium`, `Low`), and surfaces `parse_warnings` for low-text/scanned PDFs or overlapping/contradictory employment dates.
- Frontend batch modal includes drag-and-drop upload, duplicate filename warnings, upload progress indicator, per-file status, and retry handling.

### Explainable Candidate Matching
- Computes overall match score (`0–100`) from four normalized components.
- Classifies each JD skill as `demonstrated`, `skills_only`, `transferable`, or `missing` with exact supporting resume snippets and transferability rationales.
- Surfaces missing mandatory requirements independently from the overall percentage.
- Generates deterministic, evidence-linked interview verification questions and missing-skill gap probes.

### Candidate Intelligence
- Interactive **Hiring Mode Presets** (`Balanced`, `Skills-Focused`, `Experience-Focused`, `Semantic-Focused`) and collapsible **Advanced Weight Tuning** sliders.
- Real-time **What-If Simulation** (`POST /api/screen/{session_id}/simulate`) that re-ranks candidates from cached component scores without re-running ML inference.
- **Ranking Stability Analysis** across all 4 presets (`Highly Stable`, `Moderate Variance`, `Config-Sensitive`).
- **Counterfactual Analysis** showing exact hypothetical `+X.X pts` and `new_rank` if a missing skill were demonstrated.
- **Head-to-Head Compare View** (2–4 candidates) and **6-Tab Candidate Intelligence Dossier** with human-in-the-loop experience override.

### Recruiter Workflow
- Session-scoped pipeline states (`unreviewed`, `shortlisted`, `on_hold`, `rejected`, `interview_scheduled`) persisted in `candidate_applications` with an immutable `review_history` audit log.
- **Draft-First Interview Scheduling** (`POST .../invite/draft` followed by explicit `POST .../invite/confirm`) generating editable invitation emails, structured interview prep briefs, and RFC 5545 `.ics` calendar invites.
- **Shortlist CSV Export** (`GET /api/screen/{session_id}/export-shortlist`) with optional Blind Mode masking.
- **Blind Screening Toggle** masking names, filenames, emails, phone numbers, and URLs with deterministic session-level anonymous IDs (`Candidate #01`, `Candidate #02`, ...).

### AI Copilot (`Ask Sophtrix`)
- Classifies recruiter questions into `evidence_lookup`, `ranking_explanation`, or `interview_prep`.
- Uses a **3-tier fallback chain**:
  1. **Optional Cloud LLM Synthesis (`llm_verified`)**: Groq (`llama-3.3-70b-versatile`) prioritized when `GROQ_API_KEY` is set, falling back to Gemini (`gemini-2.0-flash`) when `GEMINI_API_KEY` is set.
  2. **Local Semantic Retrieval (`bge_deterministic`)**: `BAAI/bge-base-en-v1.5` bullet retrieval paired with deterministic explanation templates.
  3. **Token/BM25-Style Retrieval (`keyword_deterministic`)**: Pure local lexical retrieval + deterministic templates if embedding weights are unavailable.
- **Safeguards & Limitations**: Never modifies numeric scores or rankings; wraps resume text in `<untrusted_resume_evidence>` delimiters and redacts prompt-injection patterns; strips personal identifiers when `blind_mode=True`; validates every returned citation against actual parsed candidate evidence.

### User Interface & Auth
- **Auth & Guest Mode (`AuthGate.tsx`):** Salted `scrypt` password hashing and HMAC-SHA256 signed bearer tokens (`backend/app/auth/security.py`), with a prominent one-click **Enter as Guest** button so recruiters and reviewers can explore immediately without creating an account.
- **Dual Visual Themes:** **Midnight Aurora (Dark)** and **Lavender Bloom (Light)** glassmorphism themes with `localStorage` persistence, system-theme detection, zero-flash initialization, and `prefers-reduced-motion` support.
- **Cards & Table Views:** Toggle seamlessly between executive **Candidate Cards** (with collapsible `Signal Breakdown`) and a compact **Ranking Table** (`Candidate | Experience | Match % | Mandatory | Matched Skills | Missing Skills`).
- **Motion & Accessibility:** `framer-motion` transitions (`<MotionConfig reducedMotion="user">`) for animated `ScoreRing` sweeps, `layoutId` tab indicators, staggered card/row entrances, and `Escape`-key modal/drawer dismissal.

---

## 4. How Sophtrix Works

1. **Ingest & Parse**: The recruiter provides a JD and uploads `.pdf` / `.docx` resumes (or loads the 15-resume synthetic benchmark demo).
2. **Extract Structure & Dates**: Each document is segmented into typed sections (`experience`, `projects`, `skills`, `summary`, `education`, etc.) and date ranges are resolved to estimate total experience and flag anomalies.
3. **Verify Skill Evidence**: Normalized JD requirements are checked against resume sections in priority order using word-boundary-safe regexes and `skill_taxonomy.json`.
4. **Compute Semantic & Reranker Signals**: A local bi-encoder embeds JD responsibilities and candidate `Experience + Projects`, while an optional cross-encoder scores `(JD, candidate)` summaries.
5. **Fuse, Rank & Analyze Stability**: Normalized weights combine all four signals, rank stability is evaluated across 4 presets, and results are cached in SQLite or PostgreSQL for instant what-if simulation and shortlist management.

---

## 5. Matching Algorithm

### A. Skills Evidence Scoring

JD requirements are normalized against `backend/data/skill_taxonomy.json` (which handles punctuation-sensitive tokens such as `C++`, `Node.js`, and `.NET` via lookaround regexes). Each requirement $i$ carries an importance weight $u_i$:

- **Mandatory requirement:** $u_i = 2.0$
- **Preferred requirement:** $u_i = 1.0$

For each requirement, `evidence_engine.py` searches candidate sections in strict priority order: `experience` $\rightarrow$ `projects` $\rightarrow$ `summary` $\rightarrow$ `skills`, assigning an evidence multiplier $m_i$:

| Evidence Classification | Condition | Multiplier ($m_i$) | Snippet Attachment |
| :--- | :--- | :---: | :--- |
| **Demonstrated** | Found in `experience` or `projects` | `1.0` | Exact matching sentence/bullet |
| **Skills-Only** | Found only in `summary` or `skills` | `0.6` | Matching line from `summary` / `skills` |
| **Transferable** | Absent directly, but a mapped source skill in `transferability_map` is demonstrated in `experience` or `projects` | `credit` (configured in `skill_taxonomy.json`, typically `0.45–0.70`) | Source skill's sentence + transfer explanation |
| **Missing** | Neither direct nor transferable match found | `0.0` | Empty |

The **Weighted Skill Score** ($S_{\text{skills}} \in [0, 100]$) is computed as:

$$S_{\text{skills}} = 100 \cdot \frac{\sum_i u_i \cdot m_i}{\sum_i u_i}$$

### B. Semantic Similarity

`semantic_engine.py` uses a local **Bi-Encoder** (`BAAI/bge-base-en-v1.5`, with automatic fallback to `all-MiniLM-L6-v2` if unavailable) to compute L2-normalized embeddings independently for:
- **JD Text:** Role title + extracted responsibilities (falling back to raw JD text if empty).
- **Candidate Text:** `Experience` + `Projects` sections (falling back to `Summary`, then raw text only if both are empty). **The `Skills` section is explicitly excluded** from this embedding comparison so keyword-stuffed skill lists cannot inflate semantic similarity.

Let $c = \langle \mathbf{e}_{\text{JD}}, \mathbf{e}_{\text{cand}} \rangle \in [-1, 1]$ be the cosine similarity. Because resume–JD cosine similarities typically cluster in a narrow band, `calibrate_cosine_similarity` applies a strictly monotonic rescaled logistic curve with `midpoint` $x_0 = 0.50$ and `steepness` $k = 8.0$:

$$S_{\text{semantic}} = \begin{cases} 0.0 & \text{if } c \le 0 \\ 100.0 & \text{if } c \ge 1 \\ 100 \cdot \frac{\sigma(k(c - x_0)) - \sigma(k(0 - x_0))}{\sigma(k(1 - x_0)) - \sigma(k(0 - x_0))} & \text{otherwise} \end{cases}, \quad \sigma(z) = \frac{1}{1 + e^{-z}}$$

Because this mapping is strictly monotonic on $(0, 1)$, it spreads scores meaningfully across $[0, 100]$ **without altering candidate rank order**.

### C. Experience Sufficiency

`compute_experience_score` compares candidate years $Y_{\text{cand}}$ against the JD minimum required years $Y_{\text{min}}$:

$$S_{\text{exp}} = \begin{cases} 100.0 & \text{if } Y_{\text{min}} \le 0 \text{ or } Y_{\text{cand}} \ge Y_{\text{min}} \\ 0.0 & \text{if } Y_{\text{cand}} \le 0 \\ 100.0 \cdot \frac{Y_{\text{cand}}}{Y_{\text{min}}} & \text{otherwise} \end{cases}$$

**Overqualification is never penalized:** any candidate meeting or exceeding $Y_{\text{min}}$ receives `100.0`.

### D. Cross-Encoder Reranking

`reranker.py` optionally evaluates `(jd_summary, candidate_experience_summary)` pairs jointly using `cross-encoder/ms-marco-MiniLM-L-6-v2`. Unlike the Bi-Encoder—which encodes JD and resume independently for fast $O(N)$ comparison—the Cross-Encoder performs pairwise self-attention across both texts simultaneously to capture finer contextual alignment.

Unbounded cross-encoder logits $\ell$ are mapped onto $[0, 100]$ via standard sigmoid normalization:

$$S_{\text{rerank}} = 100 \cdot \sigma(\ell) = \frac{100}{1 + e^{-\ell}}$$

Setting `reranker = 0.0` in `ScoringWeights` cleanly bypasses model execution for fast evaluation or ablation testing.

### E. Final Weighted Score

Default weights in `ScoringWeights` are:
- **Skills Evidence (`skills`):** `0.45` (45%)
- **Semantic Fit (`semantic`):** `0.30` (30%)
- **Experience Sufficiency (`experience`):** `0.15` (15%)
- **Cross-Encoder Relevance (`reranker`):** `0.10` (10%)

Given any positive `ScoringWeights`, `normalize_weights` divides each weight by their sum so $(w_{\text{skills}}, w_{\text{semantic}}, w_{\text{exp}}, w_{\text{rerank}})$ sum to `1.0`:

$$\text{FinalScore} = w_{\text{skills}} S_{\text{skills}} + w_{\text{semantic}} S_{\text{semantic}} + w_{\text{exp}} S_{\text{exp}} + w_{\text{rerank}} S_{\text{rerank}}$$

> **Important:** `FinalScore` is a weighted decision-support index on $[0, 100]$, **not** a calibrated probability of hiring success or job performance.

---

## 6. Evidence Coverage

Sophtrix tracks **two distinct coverage metrics** that answer different questions and must never be conflated:

### 1. Claimed Evidence Coverage (`evidence_coverage_score`)
Measures **internal resume credibility**: what percentage of the candidate's *own* claimed skills are backed by at least one `Experience` or `Projects` snippet.
- **Denominator:** Unique canonicalized skills collected from `parsed_resume.extracted_skills` unioned with canonical skills found in the `Skills` section.
- **Numerator:** Count of those claimed skills matched inside `Experience` + `Projects` text.
- **Purpose:** Exposes keyword stuffing (e.g., listing 15 skills in `Skills` while demonstrating only 3 in work/projects). Candidates below `40%` are flagged as **Low Evidence Coverage (Verification Required)**.

### 2. JD Required Skill Coverage
Measures **role fit**: how many of the JD's mandatory requirements (`weight = 2.0`) are demonstrated (`score >= 0.99`) or met (`score > 0`) in the candidate's evidence items.

### Why Both Are Needed (Concrete Example)
A candidate can simultaneously exhibit:
- **90% overall match** (strong semantic alignment, full experience, and high preferred-skill match),
- **75% claimed evidence coverage** (most of their listed skills are backed by work),
- **4/5 required skills demonstrated**, and
- **1 mandatory requirement missing** (e.g., `Docker` absent from the entire resume).

Because `FinalScore` is a weighted average, a strong candidate can still score ~90% while missing a hard prerequisite. Sophtrix therefore surfaces **1 Mandatory Missing** independently on both the Candidate Card and the Dossier so recruiters never overlook a missing mandatory skill.

---

## 7. Mandatory Requirements and Explainability

In `frontend/src/utils/candidateDisplay.ts`, each candidate receives an independent mandatory status badge and an assessment label derived strictly from session data:

| Indicator | Rule / Threshold | Meaning for Recruiter |
| :--- | :--- | :--- |
| **All Mandatory Met** | `mandatoryMissing === 0` | Every mandatory JD skill has direct (`1.0x`), skills-only (`0.6x`), or transferable (`> 0`) evidence. |
| **X Mandatory Missing** | `mandatoryMissing > 0` | One or more mandatory JD skills have `0.0x` evidence; card displays a rose indicator regardless of overall score. |
| **Strong Match** | `final_score >= 80` AND `mandatoryMissing === 0` AND `evidence_coverage_score >= 70` | High overall fit, all mandatory skills present, and strong work/project backing. |
| **Verification Required** | `evidence_coverage_score < 40` OR (`mandatoryMissing > 0` AND `final_score < 65`) | Low work/project proof for claimed skills or significant mandatory gaps. |
| **Transferable Fit** | All other cases | Candidate shows partial/transferable alignment or missing mandatory items despite decent overall score. |

Low claimed evidence coverage (`< 40%`), missing mandatory skills, and `parse_warnings` (e.g., overlapping dates or low-text PDFs) are surfaced in the **Requires Verification** checklist inside the Candidate Intelligence Dossier.

---

## 8. Ranking Stability and Counterfactual Analysis

### Ranking Stability Analysis
Every evaluation automatically computes each candidate's rank across 4 preset weight configurations (`STABILITY_PRESETS` in `hybrid_ranker.py`):

| Preset Name | Skills | Semantic | Experience | Reranker |
| :--- | :---: | :---: | :---: | :---: |
| **Balanced** | `0.45` | `0.30` | `0.15` | `0.10` |
| **Skills-Focused** | `0.65` | `0.20` | `0.10` | `0.05` |
| **Experience-Focused** | `0.30` | `0.20` | `0.45` | `0.05` |
| **Semantic-Focused** | `0.25` | `0.55` | `0.10` | `0.10` |

From the 4 ranks, Sophtrix computes `bestRank = min(ranks)`, `worstRank = max(ranks)`, and `spread = worstRank - bestRank`:
- **Highly Stable:** `spread <= 1`
- **Moderate Variance:** `2 <= spread <= 3`
- **Config-Sensitive:** `spread > 3`

A **stable candidate** ranks consistently regardless of recruiter weighting philosophy, whereas a **config-sensitive candidate** depends heavily on which signal (e.g., years of experience vs. demonstrated skills) is prioritized.

### Counterfactual Analysis (Hypothetical)
For every non-demonstrated skill (`score < 1.0`), `simulate_what_if` recomputes the candidate's skill score as if that single skill were `1.0x` demonstrated, returning `score_delta` (`+X.X pts`), `new_final_score`, and `new_rank`. These values are explicitly labeled as **hypothetical** simulations—not actual candidate achievements—to help recruiters see which missing skills matter most.

---

## 9. System Architecture

### End-to-End Architecture

```mermaid
flowchart LR
    U["Recruiter (React + TypeScript + Aurora Glass UI)"] -->|POST /api/jd/analyze & /api/screen/batch| API["FastAPI REST API (/api/*)"]
    API --> DP["Document Parser (PyMuPDF + python-docx)"]
    DP --> SE["Section & Date Extractor (Regex + Heuristics)"]
    SE --> EE["Evidence & Transferability Engine (skill_taxonomy.json)"]
    SE --> SEM["Semantic Bi-Encoder (BAAI/bge-base-en-v1.5)"]
    SE --> RE["Cross-Encoder Reranker (ms-marco-MiniLM-L-6-v2)"]
    EE --> HR["Hybrid Ranker + Stability + Counterfactuals"]
    SEM --> HR
    RE --> HR
    HR --> DB[("SQLAlchemy Store (SQLite / Supabase PostgreSQL)")]
    DB -->|Cached Components & Audit Trail| API
    API -->|Ask Sophtrix| COP["Copilot (Groq/Gemini -> BGE -> Keyword Fallback)"]
    API -->|JSON + CSV + .ics| U
```

### Candidate Evaluation Request Sequence

```mermaid
sequenceDiagram
    participant R as Recruiter UI
    participant API as FastAPI Backend
    participant Parse as Parser & Extractor
    participant ML as Evidence + BGE + Cross-Encoder
    participant DB as SQLite / PostgreSQL

    R->>API: POST /api/screen/batch (jd_json, weights_json, files[])
    loop For each resume (.pdf / .docx)
        API->>Parse: extract_text_from_file() + parse_resume_sections()
        Parse-->>API: ParsedResume + parse_warnings
        API->>ML: evaluate_candidate_evidence() + compute_semantic_match() + compute_reranker_score()
        ML-->>API: CachedCandidateComponents
    end
    API->>API: rank_candidates() + 4-preset stability + counterfactual_deltas
    API->>DB: save_screening_session() + candidate rows
    DB-->>API: session_id
    API-->>R: ScreeningSessionResponse (ranked candidates & evidence)
```

---

## 10. Technology Stack

| Layer | Technologies & Verified Versions |
| :--- | :--- |
| **Frontend** | React `^18.3.1`, TypeScript `^5.6.3`, Vite `^6.0.5`, Tailwind CSS `^3.4.17`, Framer Motion, Recharts `^2.15.0`, Lucide React `^0.468.0`, DiceBear (`@dicebear/core` & `@dicebear/collection` `^9.4.3`) |
| **Backend** | Python `3.13+`, FastAPI, Uvicorn (`uvicorn[standard]`), Pydantic v2, `python-multipart`, `python-dotenv`, `httpx`, stdlib `scrypt` + HMAC-SHA256 Auth |
| **NLP & ML** | `sentence-transformers`, PyTorch (`torch`), `BAAI/bge-base-en-v1.5` (fallback `all-MiniLM-L6-v2`), `cross-encoder/ms-marco-MiniLM-L-6-v2`, `scikit-learn` (TF-IDF baseline in Eval Lab), `numpy` |
| **Document Parsing** | PyMuPDF (`pymupdf` / `fitz`), `python-docx`, `reportlab` (synthetic PDF benchmark generator) |
| **Retrieval** | Bi-Encoder dense cosine similarity, Cross-Encoder pairwise reranker, and local lexical/BM25-style token scoring in Copilot offline fallback |
| **Database & Persistence** | SQLAlchemy ORM with zero-config SQLite fallback (`sqlite:///./sophtrix.db`) or PostgreSQL / Supabase (`psycopg2-binary` via `DATABASE_URL`) |
| **Testing** | `pytest`, FastAPI `TestClient`, `tsc -b` + `vite build` |

---

## 11. Repository Structure

```text
sophtrix/
├── dev.ps1                                 # One-command Windows dev launcher (FastAPI + Vite)
├── README.md                               # Project documentation
├── backend/
│   ├── .env.example                        # Optional DATABASE_URL, GROQ_API_KEY, GEMINI_API_KEY
│   ├── requirements.txt                    # Python dependencies
│   ├── app/
│   │   ├── main.py                         # FastAPI app, CORS, /health endpoint
│   │   ├── api/routes.py                   # All /api/* REST endpoints
│   │   ├── copilot/sophtrix_copilot.py     # Citation-verified Copilot + 3-tier fallback
│   │   ├── database/db.py                  # SQLAlchemy models & session/pipeline persistence
│   │   ├── evaluation/eval_lab.py          # 4-strategy benchmark evaluation script
│   │   ├── evidence/evidence_engine.py     # Taxonomy normalization, 1.0/0.6/transfer/0.0 scoring
│   │   ├── extraction/section_extractor.py # Resume & JD section/date/link extraction
│   │   ├── matching/
│   │   │   ├── semantic_engine.py          # BGE bi-encoder + monotonic logistic calibration
│   │   │   └── reranker.py                 # Optional Cross-Encoder + sigmoid normalization
│   │   ├── models/schemas.py               # Pydantic v2 schemas & enums
│   │   ├── parsers/document_parser.py      # Column-aware PDF & DOCX table/paragraph parser
│   │   └── ranking/hybrid_ranker.py        # Hybrid fusion, stability & counterfactual simulator
│   ├── data/skill_taxonomy.json            # Canonical skills, aliases & transferability rules
│   └── tests/                              # 9 pytest suites (Stage 1–5 + Phase 1–4)
├── datasets/
│   ├── generate_synthetic.py               # Deterministic 15-resume PDF/DOCX generator
│   ├── benchmark/
│   │   ├── sample_jd.txt                   # Benchmark Senior/Mid Backend & AI Engineer JD
│   │   └── ground_truth.json               # Graded relevance labels (0–3)
│   └── synthetic_resumes/                  # 15 synthetic adversarial/realistic resumes
├── docs/
│   └── DEMO_AND_INTERVIEW_GUIDE.md         # Live demo walkthrough & technical Q&A
└── frontend/
    ├── index.html                          # Pre-render theme script, Inter/JetBrains Mono fonts
    ├── package.json                        # Node/Vite manifest
    ├── tailwind.config.js                  # Class-based darkMode + Sophtrix tokens
    ├── vite.config.ts                      # Chunk splitting & /api dev proxy
    ├── public/sophtrix-logo.png            # Sophtrix brand logo
    └── src/
        ├── App.tsx                         # Main workspace orchestration
        ├── api.ts                          # Typed REST client for /api/*
        ├── types.ts                        # TypeScript interfaces matching Pydantic models
        ├── index.css                       # Aurora Light & Eclipse Dark CSS variables & glass styles
        ├── hooks/                          # useTheme.ts, useRankingSimulation.ts
        ├── utils/                          # candidateDisplay.ts, rankingPresets.ts
        └── components/                     # GlassSidebar, TopHeader, CandidateCard, CandidateDrawer,
                                            # MatrixControlRail, CompareView, AdvancedAnalyticsView,
                                            # EvalLabView, JDIntelligenceView, SophtrixCopilot,
                                            # OnboardingWorkspace, SettingsView, Modals
```

---

## 12. Installation and Configuration

### Prerequisites
- **Python 3.13+** (tested on Python 3.13.9; Python 3.11+ compatible)
- **Node.js 18+** and **npm**
- Internet access on first run to download Hugging Face weights (`BAAI/bge-base-en-v1.5` and `cross-encoder/ms-marco-MiniLM-L-6-v2`) into the local Hugging Face cache.

### 1. Clone and Install Dependencies

```powershell
git clone https://github.com/AryanDevHub/Sophtrix.git
cd Sophtrix

# Backend dependencies
pip install -r backend/requirements.txt

# Frontend dependencies
cd frontend
npm install
cd ..
```

### 2. Environment Configuration (Optional)
Copy `backend/.env.example` to `backend/.env` if you want PostgreSQL/Supabase persistence or external LLM synthesis in `Ask Sophtrix`:

```ini
# Optional: PostgreSQL / Supabase URI. Leave unset to use local SQLite (sophtrix.db).
DATABASE_URL=postgresql://postgres:[URL_ENCODED_PASSWORD]@db.[PROJECT_REF].supabase.co:5432/postgres

# Optional: Cloud LLM keys for Ask Sophtrix synthesis (never alters scores).
# Leave blank for 100% local deterministic mode.
GROQ_API_KEY=
GEMINI_API_KEY=
```

> **Note:** Redis and Docker are **not** required. Neither a `Dockerfile` nor a Redis dependency exists in this repository.

### 3. Generate Synthetic Benchmark Resumes (If Needed)
The 15 synthetic resumes are included in `datasets/synthetic_resumes/`, or can be regenerated deterministically:

```powershell
python datasets/generate_synthetic.py
```

### 4. Start Backend & Frontend

**Option A — One-command launcher (Windows PowerShell):**
```powershell
.\dev.ps1
```

**Option B — Two terminals (cross-platform):**
```powershell
# Terminal 1: FastAPI backend (port 8000)
uvicorn backend.app.main:app --reload --port 8000

# Terminal 2: Vite React frontend (port 5173, proxies /api -> 127.0.0.1:8000)
cd frontend
npm run dev
```

Open **http://localhost:5173** in your browser.

### Production Deployment (Split-Origin: Render + Vercel)
- **Backend on Render:**
  - **Build Command:** `pip install -r backend/requirements.txt`
  - **Start Command:** `uvicorn backend.app.main:app --host 0.0.0.0 --port $PORT`
  - **Environment Variables:** `DATABASE_URL` (Supabase IPv4 Pooler URI with `postgresql+psycopg2://` auto-normalization for SQLAlchemy 2.1+), `GROQ_API_KEY` (optional), `GEMINI_API_KEY` (optional), `SOPHTRIX_AUTH_SECRET` (optional), `PYTHON_VERSION=3.11.11` (recommended).
- **Frontend on Vercel:**
  - **Root Directory:** `frontend` · **Framework Preset:** `Vite` · **Build Command:** `npm run build` · **Output Directory:** `dist`
  - **Environment Variable:** `VITE_API_BASE_URL=https://sophtrix.onrender.com/api` (see `frontend/.env.example`).

### Troubleshooting
- **First-run model download delay:** `BAAI/bge-base-en-v1.5` (~438 MB) downloads once on first screening/benchmark call. If offline, `semantic_engine.py` falls back to `all-MiniLM-L6-v2` if cached.
- **IPv6 connection error on Supabase `db.*.supabase.co:5432`:** Use the IPv4 Supabase Transaction/Session Pooler URI (`*.pooler.supabase.com:6543`) with URL-encoded special characters in the password (e.g., `@` $\rightarrow$ `%40`).
- **OpenMP thread contention on Windows:** `semantic_engine.py` sets `OMP_NUM_THREADS=1` and `MKL_NUM_THREADS=1` automatically before model loading.

---

## 13. API Documentation

All API routes are mounted under `/api` (except `GET /health` in `main.py`).

| Method | Route | Purpose |
| :--- | :--- | :--- |
| `GET` | `/health` | Service health check (`{"status": "ok", "service": "sophtrix"}`). |
| `POST` | `/api/jd/analyze` | Parse pasted JD text or `.pdf`/`.docx`/`.txt` file into `ParsedJD` + `jd_warnings`. |
| `POST` | `/api/screen/batch` | Screen 1–20 `.pdf`/`.docx` resumes against `jd_json` and `weights_json`; persists session. |
| `POST` | `/api/screen/load-demo` | Screen all 15 synthetic resumes against `sample_jd.txt` and persist session. |
| `POST` | `/api/screen/{session_id}/simulate` | Instant what-if re-ranking from cached scores with custom `weights`, `skill_overrides`, or `candidate_overrides`. |
| `PATCH` | `/api/screen/{session_id}/candidates/{candidate_id}/status` | Update pipeline status (`unreviewed`, `shortlisted`, `on_hold`, `rejected`, `interview_scheduled`) and append `review_history`. |
| `GET` | `/api/screen/{session_id}/export-shortlist` | Download shortlisted/scheduled candidates as CSV (`?blind=true` supported). |
| `POST` | `/api/screen/{session_id}/candidates/{candidate_id}/invite/draft` | Generate editable email, prep brief, and suggested schedule without mutating status. |
| `POST` | `/api/screen/{session_id}/candidates/{candidate_id}/invite/confirm` | Validate schedule, persist `interview_schedules`, transition status to `interview_scheduled`, and return RFC 5545 `.ics`. |
| `POST` | `/api/screen/{session_id}/ask` | Ask Sophtrix Copilot (`question`, `blind_mode`, `weights`, `skill_overrides`). |
| `GET` | `/api/sessions` | List saved screening sessions (`session_id`, `role_title`, `candidate_count`, `created_at`). |
| `GET` | `/api/sessions/latest` | Load and hydrate the most recent screening session. |
| `GET` | `/api/sessions/{session_id}` | Load and hydrate a specific screening session (`404` if not found). |
| `POST` | `/api/auth/register` | Create a recruiter account (`name`, `email`, `password` $\ge$ 6 chars); returns `{ token, user }` (`409` on duplicate). |
| `POST` | `/api/auth/login` | Authenticate with email/password; returns `{ token, user }` (`401` on invalid credentials). |
| `POST` | `/api/auth/guest` | Issue a signed guest session token (`role: "guest"`, `is_guest: true`). |
| `GET` | `/api/auth/me` | Validate `Authorization: Bearer <token>` and return the active user profile. |
| `GET` | `/api/evaluation/benchmark` | Run `eval_lab.py` and return 4-strategy benchmark metrics and per-candidate ranks. |

### Representative Payloads

**`POST /api/screen/{session_id}/simulate` (Request)**
```json
{
  "weights": { "skills": 0.65, "semantic": 0.20, "experience": 0.10, "reranker": 0.05 },
  "skill_overrides": { "Docker": "mandatory", "Redis": "ignored" },
  "candidate_overrides": { "cand_01": { "total_experience_years": 5.0 } }
}
```

**`POST /api/screen/{session_id}/ask` (Response)**
```json
{
  "intent": "ranking_explanation",
  "engine_mode": "bge_deterministic",
  "answer": "...",
  "verified_facts": ["..."],
  "citations": [
    {
      "candidate_id": "...",
      "candidate_name": "Arjun Mehta",
      "snippet": "Architected FastAPI microservices...",
      "section": "experience",
      "strength_label": "Demonstrated (1.0x)",
      "score": 1.0
    }
  ],
  "score_comparisons": [],
  "privacy_notice": "Local deterministic mode active; no resume data left this machine."
}
```

Common HTTP errors: `400 Bad Request` (missing JD/files or invalid schedule fields) and `404 Not Found` (unknown `session_id` or `candidate_id`).

---

## 14. Testing

The repository includes 9 `pytest` test modules covering every stage of the pipeline:

- `test_stage1_parsing.py` — PDF/DOCX extraction, two-column PDF non-interleaving, section splitting, date-range calculation, JD mandatory/preferred classification.
- `test_stage2_evidence.py` — Boundary-safe taxonomy matching (`C++`, `Node.js`, `.NET`), demonstrated vs. skills-only coverage, transferable credit, interview questions.
- `test_stage3_ranking.py` — Deterministic reproducibility to 6 decimal places, cross-encoder sigmoid & disable toggle, no overqualification penalty, stability spread, counterfactual deltas.
- `test_stage4_eval_lab.py` — All 15 synthetic resumes parse cleanly; keyword stuffer penalized outside Top 3.
- `test_stage5_api.py` — `/health`, `/api/jd/analyze` unrealistic JD warnings, `/api/screen/load-demo`, `/api/screen/{id}/simulate`.
- `test_phase1_pipeline.py` — Session-scoped status isolation, `review_history` audit trail, CSV export.
- `test_phase2_scheduling.py` — Draft-first non-mutation rule, confirmed status transition, RFC 5545 `.ics` structure.
- `test_phase3_copilot.py` — All 3 copilot intents, offline fallback, citation validation, prompt-injection neutralization.
- `test_phase4_e2e.py` — Full 15-resume end-to-end evidence-to-action verification.
- `test_auth.py` — Account registration, duplicate email rejection (`409`), login success/failure (`401`), guest token issuance, and `/api/auth/me` verification.

### Run Verification Commands

```powershell
# Backend test suite
pytest backend/tests/ -v

# Frontend TypeScript check & production build
cd frontend
npx tsc -b
npm run build
```

**Observed Verification Results:**
- `pytest backend/tests/ -v`: **25/25** Stage 1–5 + Phase 1–4 tests passed; targeted API + Auth check (`test_stage5_api.py`, `test_auth.py`) **3/3 passed**.
- `cd frontend; npx tsc -b; npm run build`: Exited `0` (`2860` modules transformed, 0 TypeScript errors, all chunks under `500 kB`).

---

## 15. Privacy, Fairness and Limitations

> **Human Review Required:** **Sophtrix is a decision-support tool, not an autonomous hiring authority.** All scores, evidence mappings, stability labels, and AI Copilot summaries are advisory and require human judgment before making hiring decisions.

### Responsible Use & Safeguards
- **No Demographic Ranking Features:** Sophtrix does not use protected characteristics (gender, age, ethnicity, or demographic assumptions) in scoring or ranking.
- **Blind Screening Mode:** Masks candidate names, filenames, emails, phone numbers, and URLs in the UI, CSV exports, interview drafts, and external Copilot prompts.
- **Untrusted Resume Isolation:** Resume snippets sent to optional cloud LLMs are wrapped in `<untrusted_resume_evidence>` delimiters with instruction-like prompt-injection patterns redacted.

### Known Engineering Limitations
- **No OCR for Scanned PDFs:** Image-only PDFs cannot be read by PyMuPDF text extraction and are flagged with a low-text warning in `parse_warnings`.
- **Taxonomy Scope:** `backend/data/skill_taxonomy.json` is tailored for software, backend, and AI/data engineering roles; non-technical or specialized domains require extending the JSON taxonomy.
- **Fixed Reference Date for `"Present"`:** Ongoing roles (`Jan 2023 - Present`) compute tenure against a deterministic reference month (`DEFAULT_REFERENCE_YM = (2026, 12)`) so scores remain reproducible across dates, which should be updated periodically.
- **Semantic & Date Heuristic Edge Cases:** Complex narrative prose without explicit skill names can elevate semantic similarity without structured proof, and non-standard date formats lower `experience_confidence` rather than guessing.
- **Synthetic Benchmark Scope:** `eval_lab.py` evaluates 15 targeted synthetic archetypes rather than a large-scale real-world hiring corpus.

---

## 16. Benchmarking

Evaluated reproducibly via `python -m backend.app.evaluation.eval_lab` against `datasets/benchmark/sample_jd.txt` and the 15 graded synthetic resumes in `datasets/synthetic_resumes/` (`ground_truth.json` relevance scale `0–3`):

| Strategy | Precision@3 | NDCG@5 | Keyword-Stuffer Trap Rate | Vikram Rao (Stuffer) Rank |
| :--- | :---: | :---: | :---: | :---: |
| **Baseline A (TF-IDF)** | `1.00` | `0.9278` | `0.00` | `#8` |
| **Baseline B (Dense Only — BGE)** | `1.00` | `0.6244` | `0.00` | `#12` |
| **Sophtrix (No Reranker, `w_rerank=0.0`)** | `1.00` | `0.9739` | `0.00` | `#11` |
| **Sophtrix Hybrid Matrix (`w_rerank=0.10`)** | `1.00` | `0.8849` | `0.00` | `#12` |

### Key Benchmark Takeaways
- **Top 3 Under Sophtrix Hybrid Matrix:** `#1 01_arjun_mehta_ideal_fit.pdf` (rel=3), `#2 07_ananya_sen_overqualified.pdf` (rel=3, 11 yrs exp with zero overqualification penalty), `#3 11_tanya_sharma_two_column.docx` (rel=2, Word layout table extraction).
- **Keyword-Stuffer Rejection:** `04_vikram_rao_keyword_stuffer.pdf` (rel=0) is pushed to `#12` (vs. `#8` under TF-IDF) because claimed skills without `Experience`/`Projects` proof receive `0.6x` and low `evidence_coverage_score`.
- **Reranker Ablation Finding:** On this 15-resume benchmark, disabling the MS MARCO Cross-Encoder (`Sophtrix (No Reranker)`) yields higher `NDCG@5` (`0.9739` vs. `0.8849`) because `ms-marco-MiniLM-L-6-v2` is trained on web passage retrieval rather than resume–JD matching. Keeping the reranker decoupled allows recruiters and engineers to toggle or replace it cleanly.

---

## 17. Roadmap

Realistic next engineering steps (excluding already-implemented capabilities):
- **Local OCR Fallback:** Integrate optional local OCR (e.g., Tesseract or PaddleOCR) when `document_parser.py` detects image-only/scanned PDFs.
- **Domain-Specific Cross-Encoder Fine-Tuning:** Replace general-purpose `ms-marco-MiniLM-L-6-v2` with a resume-JD calibrated reranker to improve `NDCG@5` over the no-reranker configuration.
- **Original PDF Inline Preview:** Render the uploaded PDF alongside extracted evidence inside `CandidateDrawer` (`Evidence & Resume` tab).
- **Multi-Domain Skill Taxonomies:** Support selectable taxonomy profiles (e.g., Product, Finance, Healthcare) alongside software/AI engineering.

---

## 18. Contributing

1. Fork the repository and create a feature branch (`git checkout -b feat/your-change`).
2. Keep backend scoring/evidence logic deterministic and covered by `pytest` tests in `backend/tests/`.
3. Verify `pytest backend/tests/ -v` and `cd frontend && npx tsc -b && npm run build` pass before opening a pull request.

---

## 19. License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

---

## 20. Acknowledgements

- **Hugging Face & BAAI** for `BAAI/bge-base-en-v1.5` and `sentence-transformers`.
- **MS MARCO / UKPLab** for `cross-encoder/ms-marco-MiniLM-L-6-v2` and `all-MiniLM-L6-v2`.
- **FastAPI, SQLAlchemy, PyMuPDF, React, Tailwind CSS, Recharts, Lucide, and DiceBear** open-source ecosystems.
