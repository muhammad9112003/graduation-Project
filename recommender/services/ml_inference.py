"""Runtime scoring for supervised similarity model."""
from __future__ import annotations

import numpy as np


def score_all_similarities(model, embeddings: np.ndarray, query_idx: int) -> np.ndarray:
    """Return similarity probability for every movie vs query_idx."""
    n = embeddings.shape[0]
    ei = embeddings[query_idx]
    ej = embeddings
    diff = np.abs(ej - ei)
    X = np.hstack([np.tile(ei, (n, 1)), ej, diff])
    if hasattr(model, "predict_proba"):
        scores = model.predict_proba(X)[:, 1]
    else:
        scores = model.predict(X).astype(np.float32)
    scores[query_idx] = -1.0
    return scores.astype(np.float32)
