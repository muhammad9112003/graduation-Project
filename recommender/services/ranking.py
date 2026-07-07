"""
Ranking helpers: poster URL normalization, hybrid similarity + quality,
and MMR-style diversification using genre overlap.
"""
from __future__ import annotations

import math
import re
from typing import Any, Iterable, List, MutableMapping, Sequence, Set

_TMDB_PREFIX = "https://image.tmdb.org/t/p/w500"


def normalize_poster_url(value: Any) -> str:
    """Turn relative TMDB paths or bare URLs into a usable https image URL."""
    raw = str(value or "").strip()
    if not raw:
        return ""
    lower = raw.lower()
    if lower.startswith("http://") or lower.startswith("https://"):
        return raw
    if raw.startswith("//"):
        return "https:" + raw
    path = raw if raw.startswith("/") else "/" + raw
    return f"{_TMDB_PREFIX}{path}"


def _genre_tokens(value: Any) -> Set[str]:
    if value is None:
        return set()
    if isinstance(value, str):
        parts = re.split(r"[,|/;،]+", value)
        return {p.strip().lower() for p in parts if p.strip()}
    if isinstance(value, (list, tuple, set)):
        return {str(v).strip().lower() for v in value if str(v).strip()}
    return {str(value).strip().lower()} if str(value).strip() else set()


def genre_redundancy(a: MutableMapping[str, Any], b: MutableMapping[str, Any]) -> float:
    """1 = identical genre sets, 0 = disjoint."""
    ga = _genre_tokens(a.get("genres"))
    gb = _genre_tokens(b.get("genres"))
    if not ga and not gb:
        return 0.0
    inter = len(ga & gb)
    union = len(ga | gb)
    return inter / union if union else 0.0


def hybrid_quality_score(similarity: float, vote_average: Any, vote_count: Any) -> float:
    """Blend vector similarity with rating and popularity (log votes)."""
    try:
        sim = float(similarity)
    except (TypeError, ValueError):
        sim = 0.0
    sim = max(0.0, min(1.0, sim))

    try:
        rating = float(vote_average or 0.0)
    except (TypeError, ValueError):
        rating = 0.0
    rating = max(0.0, min(10.0, rating))

    try:
        votes = float(vote_count or 0.0)
    except (TypeError, ValueError):
        votes = 0.0
    votes = max(0.0, votes)

    return sim * (1.0 + 0.07 * (rating / 10.0)) * (1.0 + 0.045 * math.log1p(votes))


def diversify_mmr(
    candidates: Sequence[MutableMapping[str, Any]],
    limit: int,
    *,
    lambda_relevance: float = 0.72,
) -> List[MutableMapping[str, Any]]:
    """
    Pick `limit` items using Maximal Marginal Relevance over genre overlap.
    Expects each candidate to include `_rank_score` (higher is better).
    """
    if limit <= 0 or not candidates:
        return []

    pool = sorted(candidates, key=lambda c: float(c.get("_rank_score", 0.0)), reverse=True)
    selected: List[MutableMapping[str, Any]] = []
    remaining = list(pool)

    while remaining and len(selected) < limit:
        if not selected:
            pick = remaining.pop(0)
        else:
            best_idx = 0
            best_val = -1e18
            for idx, cand in enumerate(remaining):
                rel = float(cand.get("_rank_score", 0.0))
                red = max(genre_redundancy(cand, s) for s in selected)
                mmr = lambda_relevance * rel - (1.0 - lambda_relevance) * red
                if mmr > best_val:
                    best_val = mmr
                    best_idx = idx
            pick = remaining.pop(best_idx)
        selected.append(pick)

    return selected


def annotate_and_select_similar(
    rows: Iterable[MutableMapping[str, Any]],
    limit: int,
    *,
    pool_multiplier: int = 4,
) -> List[MutableMapping[str, Any]]:
    """
    Annotate rows with `_rank_score`, take a wider pool, then diversify.
    """
    materialized: List[MutableMapping[str, Any]] = []
    for row in rows:
        r = dict(row)
        sim = r.get("similarity", 0.0)
        try:
            sim_f = float(sim)
        except (TypeError, ValueError):
            sim_f = 0.0
        r["_rank_score"] = hybrid_quality_score(
            sim_f,
            r.get("vote_average", 0.0),
            r.get("vote_count", 0.0),
        )
        materialized.append(r)

    if not materialized:
        return []

    pool_size = max(limit * pool_multiplier, limit)
    pool = materialized[:pool_size]
    return diversify_mmr(pool, limit, lambda_relevance=0.72)
