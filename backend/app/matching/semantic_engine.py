from __future__ import annotations

import math
import os
import threading
from dataclasses import dataclass
from typing import Any, List, Optional, Sequence

import numpy as np

os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")

from app.models.schemas import ParsedJD, ParsedResume, SectionType

PRIMARY_EMBEDDING_MODEL = "BAAI/bge-base-en-v1.5"
FALLBACK_EMBEDDING_MODEL = "all-MiniLM-L6-v2"

_MODEL_LOCK = threading.Lock()
_CACHED_EMBEDDER: Optional[Any] = None
_CACHED_MODEL_NAME: Optional[str] = None


def get_embedding_model(
    primary_model: str = PRIMARY_EMBEDDING_MODEL,
    fallback_model: str = FALLBACK_EMBEDDING_MODEL,
) -> Any:
    """Load and cache the SentenceTransformer embedding model as a singleton."""
    global _CACHED_EMBEDDER, _CACHED_MODEL_NAME
    if _CACHED_EMBEDDER is not None:
        return _CACHED_EMBEDDER

    with _MODEL_LOCK:
        if _CACHED_EMBEDDER is not None:
            return _CACHED_EMBEDDER

        from sentence_transformers import SentenceTransformer

        try:
            model = SentenceTransformer(primary_model, device="cpu")
            _CACHED_MODEL_NAME = primary_model
        except Exception:
            model = SentenceTransformer(fallback_model, device="cpu")
            _CACHED_MODEL_NAME = fallback_model

        model.eval()
        _CACHED_EMBEDDER = model
        return _CACHED_EMBEDDER


def get_loaded_model_name() -> Optional[str]:
    """Return the name of the currently cached embedding model, if loaded."""
    return _CACHED_MODEL_NAME


def _sigmoid(x: float) -> float:
    if x >= 0:
        return 1.0 / (1.0 + math.exp(-x))
    exp_x = math.exp(x)
    return exp_x / (1.0 + exp_x)


def calibrate_cosine_similarity(
    cosine_sim: float,
    midpoint: float = 0.50,
    steepness: float = 8.0,
) -> float:
    """
    Map raw cosine similarity in [-1, 1] onto [0, 100] via a strictly monotonic
    rescaled logistic curve.

    - Values <= 0.0 map to 0.0.
    - Values in (0.0, 1.0) are spread smoothly around `midpoint` so typical
      resume-JD similarities (0.30-0.80) differentiate meaningfully without
      distorting rank order.
    - 1.0 maps to 100.0.
    """
    if cosine_sim <= 0.0:
        return 0.0
    if cosine_sim >= 1.0:
        return 100.0

    low = _sigmoid(steepness * (0.0 - midpoint))
    high = _sigmoid(steepness * (1.0 - midpoint))
    raw = _sigmoid(steepness * (cosine_sim - midpoint))
    scaled = 100.0 * (raw - low) / (high - low)
    return round(max(0.0, min(100.0, scaled)), 6)


def _encode_texts(texts: Sequence[str], model: Any) -> np.ndarray:
    """Encode texts into L2-normalized float32 embeddings deterministically."""
    if not texts:
        return np.zeros((0, 1), dtype=np.float32)

    embeddings = model.encode(
        list(texts),
        normalize_embeddings=True,
        show_progress_bar=False,
        convert_to_numpy=True,
    )
    arr = np.asarray(embeddings, dtype=np.float32)
    if arr.ndim == 1:
        arr = arr.reshape(1, -1)
    norms = np.linalg.norm(arr, axis=1, keepdims=True)
    norms = np.where(norms == 0.0, 1.0, norms)
    return arr / norms


@dataclass
class SemanticMatchResult:
    raw_cosine_similarity: float
    semantic_score: float
    model_name: str


@dataclass
class ResponsibilityEvidence:
    responsibility: str
    best_bullet: str
    similarity: float


def compute_semantic_match(
    parsed_jd: ParsedJD,
    parsed_resume: ParsedResume,
    model: Optional[Any] = None,
) -> SemanticMatchResult:
    """Compute cosine similarity and calibrated semantic_score (0-100) between JD and resume."""
    embedder = model if model is not None else get_embedding_model()
    model_name = _CACHED_MODEL_NAME or getattr(embedder, "model_name", "custom")

    jd_parts: List[str] = []
    if parsed_jd.role_title:
        jd_parts.append(parsed_jd.role_title)
    jd_parts.extend(parsed_jd.responsibilities)
    jd_text = "\n".join(jd_parts).strip() or parsed_jd.raw_text.strip()

    exp_lines = parsed_resume.sections.get(SectionType.experience, [])
    proj_lines = parsed_resume.sections.get(SectionType.projects, [])
    candidate_parts = exp_lines + proj_lines
    if not candidate_parts:
        candidate_parts = parsed_resume.sections.get(SectionType.summary, [])
    candidate_text = "\n".join(candidate_parts).strip() or parsed_resume.raw_text.strip()

    if not jd_text or not candidate_text:
        return SemanticMatchResult(
            raw_cosine_similarity=0.0,
            semantic_score=0.0,
            model_name=model_name,
        )

    vecs = _encode_texts([jd_text, candidate_text], embedder)
    cosine_sim = float(np.dot(vecs[0], vecs[1]))
    cosine_sim = round(max(-1.0, min(1.0, cosine_sim)), 6)
    calibrated = calibrate_cosine_similarity(cosine_sim)

    return SemanticMatchResult(
        raw_cosine_similarity=cosine_sim,
        semantic_score=calibrated,
        model_name=model_name,
    )


def find_top_evidence_for_responsibilities(
    responsibilities: Sequence[str],
    resume_bullets: Sequence[str],
    model: Optional[Any] = None,
) -> List[ResponsibilityEvidence]:
    """For each JD responsibility, retrieve the top-matching resume bullet and similarity."""
    clean_resps = [r.strip() for r in responsibilities if r.strip()]
    clean_bullets = [b.strip() for b in resume_bullets if b.strip()]
    if not clean_resps:
        return []
    if not clean_bullets:
        return [
            ResponsibilityEvidence(responsibility=r, best_bullet="", similarity=0.0)
            for r in clean_resps
        ]

    embedder = model if model is not None else get_embedding_model()
    resp_vecs = _encode_texts(clean_resps, embedder)
    bullet_vecs = _encode_texts(clean_bullets, embedder)
    sim_matrix = np.matmul(resp_vecs, bullet_vecs.T)

    results: List[ResponsibilityEvidence] = []
    for idx, resp in enumerate(clean_resps):
        row = sim_matrix[idx]
        best_idx = int(np.argmax(row))
        best_sim = round(float(row[best_idx]), 6)
        results.append(
            ResponsibilityEvidence(
                responsibility=resp,
                best_bullet=clean_bullets[best_idx],
                similarity=best_sim,
            )
        )
    return results
