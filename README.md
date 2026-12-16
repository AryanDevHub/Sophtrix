# Sophtrix — Evidence-Grounded Candidate Evaluation Matrix

**Sophtrix** (*Sophia + Matrix*) is a 100% local, deterministic, and auditable candidate evaluation engine and recruiter workspace. It replaces black-box ATS percentage scores and non-reproducible LLM wrappers with a transparent, evidence-grounded decision-intelligence matrix.

---

## 1. Project Overview

Conventional Applicant Tracking Systems suffer from two major flaws:
- **Keyword Matchers (TF-IDF / Boolean):** Reward resumes that stuff buzzwords into a `Skills` section without any proof of hands-on execution in `Experience` or `Projects`.
- **Opaque Embedding / LLM Wrappers:** Output uncalibrated similarity scores, drift across runs, penalize non-standard phrasing, and offer no audit trail for *why* one candidate outranked another.

Sophtrix solves this by decoupling **structured evidence verification**, **semantic alignment**, **experience sufficiency**, and **cross-encoder reranking** into a reproducible matrix where every point is traceable to an exact resume quote.

---

## 2. Key Differentiators

- **Evidence Graph & Anti-Keyword-Stuffing:** Searches resume sections in priority order (`Experience -> Projects -> Summary -> Skills`) and assigns `1.0x` (**Demonstrated**) for verified work/project snippets, `0.6x` (**Skills-Only**) for unverified claims, and `0.45–0.70x` (**Transferable**) via `skill_taxonomy.json` (e.g., `Angular -> React`, `MySQL -> PostgreSQL`, `Flask -> FastAPI`). Computes an `evidence_coverage_score` (`0–100%`) to expose keyword stuffers.
- **Decoupled Hybrid Scoring + Cross-Encoder Reranking:** Combines `BAAI/bge-base-en-v1.5` bi-encoder similarity with an optional `cross-encoder/ms-marco-MiniLM-L-6-v2` reranker (`reranker=0.0` disables it cleanly for ablation benchmarking).
- **Ranking Stability Analysis:** Automatically evaluates every candidate across 4 preset weight profiles (**Balanced**, **Skills-Focused**, **Experience-Focused**, **Semantic-Focused**) and labels rank spread (`Highly Stable`, `Moderate Variance`, `Config-Sensitive`).
- **Interactive What-If & Counterfactual Simulator:** Re-ranks candidates instantaneously from SQLite-cached component scores when recruiters adjust weight sliders, toggle JD skills (`Mandatory` / `Preferred` / `Off`), or inspect missing-skill counterfactuals (`+X.X pts` and new rank).
- **Blind Screening Toggle:** One-click masking of candidate names, filenames, and personal identifiers (`Candidate #01`, `Candidate #02`...) across the entire UI.
- **Human-in-the-Loop Experience Verification:** Surfaces `parse_warnings` for date anomalies or low-text PDFs and lets recruiters override extracted experience years with instant score recalculation.
- **Evidence-to-Action Traceability:** Full auditable workflow from `Resume Evidence` → `Hybrid Matrix Score` → `Session-Scoped Shortlist & Audit History` (`candidate_applications` + `review_history`) → `Draft-First .ics Scheduling` (`interview_schedules`, RFC 5545 `.ics`) → `Ask Sophtrix` Citation-Verified Copilot.
- **Prompt-Injection Safeguards & 3-Tier Offline Fallback:** Neutralizes instruction-like directives inside resumes, wraps candidate snippets in `<untrusted_resume_evidence>` delimiters, enforces `blind_mode` masking before any external LLM call, validates every citation post-generation, and falls back cleanly (`Optional Gemini/Groq` → `BAAI/bge-base-en-v1.5` → `BM25/Keyword Deterministic Templates`).

---

## 3. System Architecture Diagram

```text
+-------------------------------------------------------------------------+
|               Document Parsing (PyMuPDF .pdf, python-docx .docx)        |
|        Paragraph + Word Layout Table Extraction + Low-Text Warnings     |
+------------------------------------+------------------------------------+
                                     |
                                     v
+-------------------------------------------------------------------------+
|                  Section & Date Extraction (Deterministic)              |
|   Summary / Skills / Experience / Projects / Education + Date Anomalies |
+--------+---------------------------+---------------------------+--------+
         |                           |                           |
         v                           v                           v
+------------------+      +--------------------+      +-------------------+
| Evidence &       |      | Semantic Engine    |      | Cross-Encoder     |
| Transferability  |      |                    |      | Reranker          |
| Engine           |      | BAAI/bge-base-en   |      | ms-marco-MiniLM-  |
|                  |      | -v1.5 (Singleton)  |      | L-6-v2 (Optional) |
| skill_taxonomy   |      | Logistic-Calibrated|      | Sigmoid-Normalized|
| .json (1.0/0.6/  |      | Cosine Similarity  |      | Pairwise Logits   |
| Transfer/0.0x)   |      |                    |      |                   |
+--------+---------+      +---------+----------+      +---------+---------+
         |                          |                           |
         +--------------------------+---------------------------+
                                    |
                                    v
+-------------------------------------------------------------------------+
|                Hybrid Ranker & SQLite/PostgreSQL Audit Store           |
|  * Weighted Fusion + 4-Preset Stability + What-If Counterfactuals       |
|  * Persists sessions, parsed JDs & audit logs (Supabase PG or SQLite)   |
+------------------------------------+------------------------------------+
                                     | FastAPI REST (/api/*)
                                     v
+-------------------------------------------------------------------------+
|              React + TypeScript + Tailwind CSS Workspace                |
|   Evaluation Matrix | 5-Tab Evidence Drawer | JD Intel | Eval Lab       |
+-------------------------------------------------------------------------+
```

---

## 4. Mathematical Formulation

### Normalized Final Score
Given normalized weights $(w_{\text{skills}}, w_{\text{semantic}}, w_{\text{exp}}, w_{\text{rerank}})$ summing to $1.0$ (default: $0.45, 0.30, 0.15, 0.10$):

$$\text{FinalScore} = w_{\text{skills}} S_{\text{skills}} + w_{\text{semantic}} S_{\text{semantic}} + w_{\text{exp}} S_{\text{exp}} + w_{\text{rerank}} S_{\text{rerank}}$$

### Evidence-Weighted Skill Score ($S_{\text{skills}}$)
For each JD requirement $i$ with importance weight $u_i \in \{2.0 \text{ (Mandatory)}, 1.0 \text{ (Preferred)}\}$ and evidence multiplier $m_i \in \{1.0, 0.6, \text{credit} \in [0.45, 0.70], 0.0\}$:

$$S_{\text{skills}} = 100 \cdot \frac{\sum_i u_i \cdot m_i}{\sum_i u_i}$$

### Semantic Calibration ($S_{\text{semantic}}$) & Bi-Encoder vs. Cross-Encoder Separation
- **Bi-Encoder (`BAAI/bge-base-en-v1.5`) vs. Cross-Encoder (`ms-marco-MiniLM-L-6-v2`):** The bi-encoder embeds JD responsibilities and candidate `Experience + Projects` independently in $O(N)$ time, while the optional cross-encoder performs pairwise self-attention over `(JD, candidate)` summaries (`reranker=0.0` disables it cleanly for ablation).
- **Logistic Calibration Rationale:** Raw cosine similarities for resume–JD pairs typically cluster in `[0.25, 0.85]`. Mapping $c \in [-1, 1]$ through a strictly monotonic rescaled logistic curve ($\sigma(x) = \frac{1}{1+e^{-x}}$, $k=8.0$, $x_0=0.50$) spreads scores meaningfully across `[0, 100]` without distorting rank order:

$$S_{\text{semantic}} = \begin{cases} 0.0 & \text{if } c \le 0 \\ 100.0 & \text{if } c \ge 1 \\ 100 \cdot \frac{\sigma(k(c - x_0)) - \sigma(k(0 - x_0))}{\sigma(k(1 - x_0)) - \sigma(k(0 - x_0))} & \text{otherwise} \end{cases}$$

### Claimed vs. JD Required Evidence Coverage
- **Claimed Evidence Coverage (`0–100%`):** Percentage of a candidate's own listed skills in `Skills` that are backed by at least one `Experience` or `Projects` bullet (flags `< 40%` as *Low Evidence Coverage (Verification Required)*).
- **JD Required Skill Coverage (`X/Y Proven`):** Number of mandatory JD requirements (`weight = 2.0`) demonstrated (`1.0x`) in `Experience` or `Projects`, surfaced independently on every card (`All Mandatory Met` vs. `X Mandatory Missing`).

### Experience Alignment ($S_{\text{exp}}$)
Overqualified candidates ($Y_{\text{cand}} \ge Y_{\text{min}}$) are **never** penalized:

$$S_{\text{exp}} = \begin{cases} 100.0 & \text{if } Y_{\text{cand}} \ge Y_{\text{min}} \text{ or } Y_{\text{min}} \le 0 \\ 100.0 \cdot \frac{Y_{\text{cand}}}{Y_{\text{min}}} & \text{otherwise} \end{cases}$$

---

## 5. Algorithm Evaluation Lab Results

Evaluated on `datasets/benchmark/sample_jd.txt` and 15 synthetic candidate resumes (`datasets/synthetic_resumes/`) via `python -m backend.app.evaluation.eval_lab`:

| Strategy | Precision@3 | NDCG@5 | Keyword-Stuffer Trap Rate | Vikram Rao (Stuffer) Rank |
| :--- | :---: | :---: | :---: | :---: |
| **Baseline A (TF-IDF Keyword Cosine)** | 1.00 | 0.9278 | 0.00 | #8 |
| **Baseline B (Dense Embedding Only)** | 1.00 | 0.6244 | 0.00 | #12 |
| **Sophtrix Hybrid Matrix** | **1.00** | **0.8849** | **0.00** | **#12** |

*Top 3 under Sophtrix Hybrid Matrix: `#1 01_arjun_mehta_ideal_fit.pdf`, `#2 07_ananya_sen_overqualified.pdf` (11 yrs exp, zero penalty), `#3 11_tanya_sharma_two_column.docx` (extracted from Word layout tables).*

### Limitations & Future Improvements
- **No OCR for Scanned PDFs:** Image-only PDFs are flagged with `Low text content detected` in `parse_warnings`; adding local Tesseract/PaddleOCR would support scanned resumes.
- **Multi-Column PDF Layouts:** While Word layout tables are parsed cleanly, complex multi-column PDFs can interleave lines; layout-aware bounding-box clustering (`fitz` block coordinates) is a natural next step.
- **Taxonomy Coverage:** `backend/data/skill_taxonomy.json` targets software, backend, and AI/data roles; non-technical domains require extending the JSON taxonomy.
- **Fixed Date Reference:** `"Present"` employment ranges use a fixed deterministic reference date (`DEFAULT_REFERENCE_YM = (2026, 12)`) so scores remain bit-for-bit reproducible across calendar dates.
- **Synthetic Benchmark Scope:** The 15-resume benchmark validates targeted adversarial archetypes rather than a large-scale real-world hiring dataset.

---

## 6. Quickstart & Testing

### Backend (FastAPI + PostgreSQL/Supabase or SQLite + Pytest)
```powershell
# From the repository root: sophtrix/
pip install -r backend/requirements.txt

# (Optional) Configure Supabase / PostgreSQL persistence via backend/.env
# Copy backend/.env.example to backend/.env and set DATABASE_URL.
# When DATABASE_URL is unset, Sophtrix automatically uses local SQLite (sophtrix.db).

# Generate the 15-resume synthetic benchmark dataset
python datasets/generate_synthetic.py

# Run all Stage 1–5 unit & API tests
pytest backend/tests/ -v

# Print the Evaluation Lab comparison table
python -m backend.app.evaluation.eval_lab

# Start the FastAPI server
uvicorn backend.app.main:app --reload --port 8000
```

### Frontend (React + TypeScript + Tailwind)
```powershell
# In a second terminal, from sophtrix/frontend/
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173** and click **Load 15-Resume Benchmark Demo** to explore the Evaluation Matrix, 5-tab Evidence Drawer, Blind Screening toggle, and Algorithm Evaluation Lab.
