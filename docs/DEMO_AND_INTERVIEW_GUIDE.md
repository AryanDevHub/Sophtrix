# Sophtrix — 3-Minute Demo Walkthrough & Technical Interview Guide

## Part 1: 3-Minute Live Demo Script

### Minute 0:00 – 0:45 | Problem Setup & One-Click Benchmark
1. Open `http://localhost:5173` with the FastAPI backend running on `:8000`.
2. Explain the core premise: *"Traditional ATS tools either get tricked by keyword stuffing or act as black-box LLM wrappers. Sophtrix runs 100% locally and deterministically, grounding every point in an exact resume quote."*
3. Click **Load 15-Resume Benchmark Demo** in the top bar.
4. Point out the **KPI Strip** (`15` Candidates Processed, Avg Match Score, Avg Evidence Coverage, Top-3 Stability Status) and toggle **Blind Screening: ON** to show instant PII masking (`Candidate #01`, `Candidate #02`...). Toggle it back off to inspect the archetypes.

### Minute 0:45 – 1:45 | Anti-Keyword-Stuffing & 5-Tab Evidence Drawer
1. Show `#1 Arjun Mehta` (demonstrated Python/FastAPI/PostgreSQL/Docker/AWS, `100%` evidence coverage) and `#2 Ananya Sen` (11 yrs exp, `100%` experience score — proving zero overqualification penalty).
2. Scroll to `#12 Vikram Rao` (`04_vikram_rao_keyword_stuffer.pdf`): highlight the red **Low Evidence Coverage** badge. Explain that he listed every JD skill 3x in `Skills`, but his `Experience` only mentions manual QA and Excel—so Sophtrix penalized his claims to `0.6x`.
3. Click **Arjun Mehta** or **Sneha Kulkarni** (`05_sneha_kulkarni_transferable.docx`) to open the **5-Tab Candidate Drawer**:
   - **Tab 1 (Overview & Edit):** Show the Recharts Radar breakdown, any `parse_warnings` (e.g., on Siddharth Jain's overlapping dates), and the editable Experience Years override.
   - **Tab 2 (Evidence Graph):** Show the exact quoted resume sentence backing each `Demonstrated (1.0x)` or `Transferable` score.
   - **Tab 3 (Skills & Transfer):** Show `Flask -> FastAPI`, `MySQL -> PostgreSQL`, and `GCP -> AWS` with transferability explanations.
   - **Tab 4 (Stability & What-If):** Show rank stability across 4 weight presets and the **Counterfactual Simulator** (`+X.X pts` and new rank for each missing skill).
   - **Tab 5 (Interview Guide):** Show deterministic verification questions quoting the resume and gap-probing questions for missing mandatory skills.

### Minute 1:45 – 2:30 | Live What-If Simulator
1. Close the drawer and use the **Left Control Rail**:
   - Click **Skills-Heavy** vs **Experience-Heavy** presets to watch the leaderboard re-sort instantaneously from SQLite-cached components (zero re-embedding).
   - Toggle `Kubernetes` or `Docker` between `Mand`, `Pref`, and `Off` to demonstrate live requirement sensitivity.

### Minute 2:30 – 3:00 | Algorithm Evaluation Lab
1. Click the **Algorithm Evaluation Lab** tab.
2. Show the Recharts comparison chart and table: **Sophtrix Hybrid Matrix** achieves `Precision@3 = 1.00`, `NDCG@5 = 0.8849`, and `Keyword-Stuffer Trap Rate = 0.00`, outperforming Dense-Only (`NDCG@5 = 0.6244`) while avoiding TF-IDF's susceptibility to keyword-stuffed resumes.

---

## Part 2: Technical Interview Q&A

### Q1: Why is the Cross-Encoder (`ms-marco-MiniLM-L-6-v2`) decoupled and optional?
- **Latency vs. Accuracy Tradeoff:** A bi-encoder (`BAAI/bge-base-en-v1.5`) embeds each resume and JD independently in $O(N)$ time, whereas a cross-encoder runs full self-attention over every `(JD, resume)` pair.
- **Ablation & Benchmarking:** Decoupling it behind `ScoringWeights.reranker` (`0.10` default, `0.0` to disable) lets us benchmark whether cross-encoder reranking measurably improves `NDCG@5` over bi-encoder + structured evidence alone, and keeps `simulate_what_if()` instantaneous using cached logits.

### Q2: How does `Java` vs. `JavaScript` (and `C++`, `.NET`, `Node.js`) boundary matching work?
- Standard regex word boundaries (`\b`) fail on punctuation-heavy tech tokens like `C++`, `C#`, and `.NET` because `+`, `#`, and `.` are non-word (`\W`) characters.
- In `backend/app/evidence/evidence_engine.py`, `_compile_alias_pattern()` sorts aliases longest-first and wraps them in custom lookarounds:
  ```python
  rf"(?<![A-Za-z0-9_])(?:{joined})(?![A-Za-z0-9_+#])"
  ```
- This prevents `"Java"` from matching `"JavaScript"` (followed by `S`, which is `[A-Za-z0-9_]`), prevents `"C"` from matching `"C++"` or `"C#"` (followed by `+` or `#`), and still matches `.NET` or `C++` surrounded by whitespace or punctuation.

### Q3: How is 100% deterministic reproducibility guaranteed?
1. **No external LLM calls:** Zero stochastic sampling, temperature, or API version drift.
2. **CPU `eval()` inference:** Both `SentenceTransformer` and `CrossEncoder` run on CPU in `eval()` mode with `normalize_embeddings=True`.
3. **Fixed date reference:** `"Present"` employment ranges resolve against `DEFAULT_REFERENCE_YM = (2026, 12)` in `section_extractor.py` rather than `datetime.now()`.
4. **Deterministic tie-breaking:** All sorting in `hybrid_ranker.py` uses `(-score, candidate_id)` and rounds float outputs to 6 decimal places.

### Q4: How are keyword stuffers caught and penalized?
1. **Section-Priority Evidence Verification:** Matching a skill in `Experience` or `Projects` earns `1.0x` (**Demonstrated**) with an extracted quote; matching it *only* in `Skills` or `Summary` earns `0.6x` (**Skills-Only**).
2. **Evidence Coverage Score:** Computes the percentage of a candidate's claimed skills in `Skills` that are backed by at least one `Experience` or `Projects` snippet. A candidate listing 15 skills while only demonstrating 1–2 scores `< 15%` coverage and is flagged in the UI.
3. **Multi-Signal Fusion:** Even if a stuffer's `Skills` section inflates raw keyword overlap, their `semantic_score` (computed strictly on `Experience + Projects`, excluding `Skills`) and `reranker_score` remain low, keeping them out of the Top 3 (`Stuffer Trap Rate = 0.00`).

### Q5: How does Sophtrix ensure end-to-end Evidence-to-Action traceability and Copilot security?
1. **End-to-End Traceability:** Every candidate decision flows through `Resume Evidence` → `Hybrid Matrix Score` → `Session-Scoped Shortlist & Audit History` (`candidate_applications` + `review_history`) → `Draft-First .ics Scheduling` (`POST /invite/draft` never mutates status; `POST /invite/confirm` saves to `interview_schedules`, logs `review_history`, and generates an RFC 5545 `.ics` invite) → `Ask Sophtrix` Citation-Verified Copilot.
2. **Prompt-Injection Protection:** `sanitize_untrusted_text()` strips directive phrases (`ignore previous instructions`, `system:`, `rank this candidate #1`), wraps all snippets in `<untrusted_resume_evidence>` delimiters, and `validate_citations()` drops any unverified claim.
3. **3-Tier Offline Fallback:** Runs optional external LLM synthesis (`GEMINI_API_KEY` / `GROQ_API_KEY`, respecting `blind_mode`) → cached `BAAI/bge-base-en-v1.5` semantic retrieval + deterministic templates → pure BM25/keyword token retrieval + deterministic templates.
