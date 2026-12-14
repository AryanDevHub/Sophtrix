from __future__ import annotations

import math
import threading
from typing import Any, Optional

RERANKER_MODEL_NAME = "cross-encoder/ms-marco-MiniLM-L-6-v2"

_RERANKER_LOCK = threading.Lock()
_CACHED_RERANKER: Optional[Any] = None


def get_reranker_model(model_name: str = RERANKER_MODEL_NAME) -> Any:
    """Load and cache the CrossEncoder reranker model as a singleton."""
    global _CACHED_RERANKER
    if _CACHED_RERANKER is not None:
        return _CACHED_RERANKER

    with _RERANKER_LOCK:
        if _CACHED_RERANKER is not None:
            return _CACHED_RERANKER

        from sentence_transformers import CrossEncoder

        model = CrossEncoder(model_name, device="cpu")
        if hasattr(model, "model") and hasattr(model.model, "eval"):
            model.model.eval()
        _CACHED_RERANKER = model
        return _CACHED_RERANKER


def sigmoid_normalize(logit: float) -> float:
    """Map an unbounded cross-encoder logit onto [0, 100] via sigmoid."""
    if logit >= 0:
        prob = 1.0 / (1.0 + math.exp(-logit))
    else:
        exp_val = math.exp(logit)
        prob = exp_val / (1.0 + exp_val)
    return round(100.0 * prob, 6)


def compute_reranker_score(
    jd_summary: str,
    candidate_experience_summary: str,
    enabled: bool = True,
    model: Optional[Any] = None,
) -> float:
    """
    Score a (jd_summary, candidate_experience_summary) pair onto 0-100.
    Returns 0.0 immediately when disabled (e.g., when reranker weight is 0.0).
    """
    if not enabled:
        return 0.0
    if not jd_summary.strip() or not candidate_experience_summary.strip():
        return 0.0

    reranker = model if model is not None else get_reranker_model()
    scores = reranker.predict([(jd_summary, candidate_experience_summary)])
    raw_logit = float(scores[0])
    return sigmoid_normalize(raw_logit)
