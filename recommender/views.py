"""
🎬 Movie Recommendation System (FINAL PRO VERSION)
✔ Movie Search
✔ Genre Search
✔ Actor Search 🔥
✔ Combined Filters (Movie + Genre + Actor + Country)
✔ Smart Matching (Arabic + English)
✔ Safe Django Loading
"""

import logging
import threading
from pathlib import Path
from typing import Dict, List, Optional

import pandas as pd
import numpy as np
import json
import pickle
import re
from urllib.parse import quote
from urllib.request import Request, urlopen
from urllib.error import URLError, HTTPError

from django.conf import settings
from django.http import JsonResponse, HttpResponse, HttpResponseBadRequest, HttpResponseRedirect
from django.shortcuts import render
from django.views.decorators.http import require_http_methods
from difflib import get_close_matches

from .services.ranking import annotate_and_select_similar, normalize_poster_url
from .services.ml_inference import score_all_similarities


# =========================
# 🔤 Normalize Arabic
# =========================
def normalize_arabic(text: str) -> str:
    if not isinstance(text, str):
        return ""

    text = text.lower()
    text = re.sub("[إأآا]", "ا", text)
    text = re.sub("ى", "ي", text)
    text = re.sub("ة", "ه", text)
    text = re.sub(r"[ًٌٍَُِّْـ]", "", text)
    text = re.sub(r"[^\w\s]", "", text)
    text = re.sub(r"\s+", " ", text)

    return text.strip()


def compact_normalized(text: str) -> str:
    """Normalize text then remove spaces for flexible matching."""
    return normalize_arabic(text).replace(" ", "")


def split_multivalue_text(value) -> List[str]:
    """Split CSV string fields that may use different separators."""
    if value is None:
        return []
    if isinstance(value, (list, tuple, set, np.ndarray)):
        return [str(v).strip() for v in value if str(v).strip()]

    text = str(value).strip()
    if not text:
        return []

    parts = re.split(r"[,|/;،]+", text)
    return [p.strip() for p in parts if p.strip()]


# =========================
# 🎭 GENRES MAP
# =========================
GENRE_MAP = {
    "كوميدي": ["كوميدي", "كوميديا", "كوميديه", "كوميدى", "comedy"],
    "اكشن": ["اكشن", "أكشن", "حركة", "action"],
    "دراما": ["دراما", "drama"],
    "رومانسي": ["رومانسي", "رومانسية", "romance", "romantic"],
    "رعب": ["رعب", "horror"],
    "خيال": ["خيال", "فانتازيا", "fantasy"],
    "خيال علمي": ["خيال علمي", "خيالعلمي", "scifi", "sciencefiction"],
    "جريمة": ["جريمة", "crime"],
    "اثارة": ["اثارة", "إثارة", "تشويق", "thriller"],
    "غموض": ["غموض", "mystery"],
    "تاريخ": ["تاريخ", "history"],
    "حرب": ["حرب", "war"],
    "موسيقى": ["موسيقى", "music"],
    "وثائقي": ["وثائقي", "documentary"]
}


STOP_WORDS = {
    "movie", "movies", "film", "films", "فيلم", "افلام", "فيلمين", "فلم",
    "genre", "type", "kind", "نوع", "انواع", "ابحث", "search", "recommend",
    "recommendation", "like", "similar", "ممثل", "actor", "actors", "by", "with",
    "country", "بلد", "دوله", "دولة", "from"
}


def extract_genres(query: str):
    q = normalize_arabic(query)
    q_compact = compact_normalized(query)
    found = []

    for key, values in GENRE_MAP.items():
        for v in values:
            norm_variant = normalize_arabic(v)
            compact_variant = compact_normalized(v)
            if norm_variant in q or compact_variant in q_compact:
                found.append(key)

    return dedupe_preserve_order(found)


def strip_genre_terms(query: str, detected_genres: List[str]) -> str:
    cleaned = query
    for genre in detected_genres:
        for variant in GENRE_MAP.get(genre, []):
            cleaned = re.sub(re.escape(variant), " ", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(re.escape(genre), " ", cleaned, flags=re.IGNORECASE)

    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def clean_actor_query(text: str) -> str:
    normalized_words = [
        w for w in normalize_arabic(text).split()
        if w and w not in STOP_WORDS
    ]
    return " ".join(normalized_words)


def extract_year(query: str) -> Optional[int]:
    match = re.search(r"\b(19\d{2}|20\d{2})\b", query)
    if not match:
        return None
    return int(match.group(1))


def extract_min_rating(query: str) -> Optional[float]:
    q = normalize_arabic(query)

    # Explicit rating intent (arabic/english), e.g. "rate 7", "تقييم 8.5"
    keyword_match = re.search(
        r"(?:rate|rating|rated|تقييم|التقييم)\s*[:=]?\s*(10(?:\.0+)?|[0-9](?:\.[0-9])?)",
        q,
    )
    if keyword_match:
        value = float(keyword_match.group(1))
        return min(max(value, 0.0), 10.0)

    # Common format e.g. "8/10"
    slash_match = re.search(r"\b(10(?:\.0+)?|[0-9](?:\.[0-9])?)\s*/\s*10\b", q)
    if slash_match:
        value = float(slash_match.group(1))
        return min(max(value, 0.0), 10.0)

    return None


def dedupe_preserve_order(items: List[str]) -> List[str]:
    seen = set()
    ordered = []
    for item in items:
        if item not in seen:
            seen.add(item)
            ordered.append(item)
    return ordered


def dedupe_names_by_compact(items: List[str]) -> List[str]:
    seen = set()
    ordered = []
    for item in items:
        key = compact_normalized(item)
        if key and key not in seen:
            seen.add(key)
            ordered.append(item)
    return ordered


# =========================
# 🔧 GLOBALS
# =========================
logger = logging.getLogger(__name__)

_RECOMMENDER = None
_MODEL_LOAD_PROGRESS = 0
_LOAD_ERROR = None


# =========================
# 🎬 MODEL CLASS
# =========================
class MovieRecommender:

    def __init__(self, model_dir='models'):
        self.model_dir = Path(model_dir)
        self.metadata = None
        self.embeddings = None
        self.rf_model = None
        self.model_metrics = {}
        self.model_type = ""
        self.title_to_idx = None
        self.normalized_map = {}
        self.actor_map = {}
        self.country_map = {}
        self.full_dataset = None
        self.filter_rows = []
        self.title_details_map = {}

        self._load_models()

    # =========================
    # 📦 LOAD MODELS
    # =========================
    def _load_models(self):

        global _MODEL_LOAD_PROGRESS

        self.metadata = pd.read_parquet(self.model_dir / 'movie_metadata.parquet')
        if 'poster_url' not in self.metadata.columns:
            self.metadata['poster_url'] = ''
        if 'vote_count' not in self.metadata.columns:
            self.metadata['vote_count'] = 0.0
        csv_path = self.model_dir.parent / 'arabic_movies_clean.csv'
        if csv_path.exists():
            self.full_dataset = pd.read_csv(csv_path, low_memory=False).fillna("")

        emb_path = self.model_dir / 'movie_embeddings.npy'
        model_path = self.model_dir / 'recommendation_model.pkl'

        if not emb_path.exists() or not model_path.exists():
            raise FileNotFoundError(
                "ML model not found. Run: cd training && python train.py"
            )

        self.embeddings = np.load(emb_path)
        with open(model_path, 'rb') as f:
            self.rf_model = pickle.load(f)

        config_path = self.model_dir / 'config.json'
        if config_path.exists():
            with open(config_path, 'r', encoding='utf-8') as f:
                cfg = json.load(f)
            self.model_metrics = cfg.get('metrics', {})
            self.model_type = cfg.get('model_type', 'RandomForest')

        with open(self.model_dir / 'title_to_idx.json', 'r', encoding='utf-8') as f:
            self.title_to_idx = json.load(f)

        # 🔹 Normalize titles
        self.normalized_map = {
            normalize_arabic(t): t
            for t in self.title_to_idx.keys()
        }

        # 🔥 Build Actor Map
        for _, row in self.metadata.iterrows():
            for actor in row.get("actors", []):
                self._add_actor_aliases(actor, actor)

            for country in self._to_list(row.get("country", [])):
                norm_country = normalize_arabic(country)
                if norm_country and norm_country not in self.country_map:
                    self.country_map[norm_country] = country

        # Also index full CSV values (if available) for broader matching.
        if self.full_dataset is not None and len(self.full_dataset) > 0:
            for _, row in self.full_dataset.iterrows():
                title_ar = str(row.get("name_ar", "")).strip()
                title_en = str(row.get("name_eg", "")).strip()
                release_date = str(row.get("date", "")).strip()
                plot = str(row.get("plot", "")).strip()
                new_poster_url = str(row.get("new_poster_url", "")).strip()
                poster_url = str(row.get("poster_url", "")).strip()

                for raw_title in [title_ar, title_en]:
                    norm_title = normalize_arabic(raw_title)
                    if norm_title and norm_title not in self.title_details_map:
                        self.title_details_map[norm_title] = {
                            "release_date": release_date,
                            "plot": plot,
                            "new_poster_url": new_poster_url,
                            "poster_url": poster_url,
                        }

                for actor in split_multivalue_text(row.get("actors_ar", "")):
                    self._add_actor_aliases(actor, actor)

                for country in [c.strip().replace(" ", "") for c in str(row.get("country", "")).split(",") if c.strip()]:
                    norm_country = normalize_arabic(country)
                    if norm_country and norm_country not in self.country_map:
                        self.country_map[norm_country] = country

        # Build in-memory rows once so every search avoids DataFrame iterrows overhead.
        self.filter_rows = list(self._build_filter_rows())

        _MODEL_LOAD_PROGRESS = 100

    def _add_actor_aliases(self, raw_name: str, canonical_name: str):
        norm = normalize_arabic(raw_name)
        compact = compact_normalized(raw_name)

        if norm and norm not in self.actor_map:
            self.actor_map[norm] = canonical_name
        if compact and compact not in self.actor_map:
            self.actor_map[compact] = canonical_name

    # =========================
    # 🔍 FIND MOVIE
    # =========================
    def find_movie(self, title: str) -> Optional[str]:

        t = normalize_arabic(title)

        if t in self.normalized_map:
            return self.normalized_map[t]

        for k in self.normalized_map:
            if t in k:
                return self.normalized_map[k]

        matches = get_close_matches(t, list(self.normalized_map.keys()), n=1, cutoff=0.6)
        if matches:
            return self.normalized_map[matches[0]]

        return None

    # =========================
    # 🎭 FIND ACTOR 🔥
    # =========================
    def find_actor(self, name: str) -> Optional[str]:

        n = normalize_arabic(name)
        if not n:
            return None
        n_compact = n.replace(" ", "")

        if n in self.actor_map:
            return self.actor_map[n]
        if n_compact in self.actor_map:
            return self.actor_map[n_compact]

        # Avoid aggressive fuzzy/substring matching for very short or single-word
        # queries because generic genre words can collide with actor names.
        name_parts = [p for p in n.split() if p]
        allow_loose_matching = len(name_parts) >= 2

        if not allow_loose_matching:
            return None

        for k in self.actor_map:
            if n in k or n_compact in k:
                return self.actor_map[k]

        matches = get_close_matches(n, list(self.actor_map.keys()), n=1, cutoff=0.85)
        if matches:
            return self.actor_map[matches[0]]

        return None

    # =========================
    # 🔎 SEARCH MOVIES
    # =========================
    def search_movies(self, query: str, n=20):

        q = normalize_arabic(query)
        if not q:
            return []

        results: list[str] = []
        seen: set[str] = set()

        def add_title(title: str) -> None:
            title = str(title or "").strip()
            if title and title not in seen:
                seen.add(title)
                results.append(title)

        for row in self.filter_rows:
            title = str(row.get("title", "") or "").strip()
            title_en = str(row.get("title_en", "") or "").strip()
            plot = str(row.get("plot", "") or "").strip()
            if not title and not title_en and not plot:
                continue

            normalized_search_text = normalize_arabic(" ".join([title, title_en, plot]))
            if q not in normalized_search_text:
                continue

            candidate_title = title or title_en
            if candidate_title:
                add_title(candidate_title)
                if len(results) >= n:
                    break

        if len(results) < n:
            for k, v in self.normalized_map.items():
                if q in k and v not in seen:
                    add_title(v)
                    if len(results) >= n:
                        break

        return results[:n]

    def _movie_text_search_results(self, query: str, n: Optional[int] = None):
        q = normalize_arabic(query)
        if not q:
            return []

        results = []
        seen = set()

        for row in self.filter_rows:
            title = str(row.get("title", "") or "").strip()
            title_en = str(row.get("title_en", "") or "").strip()
            plot = str(row.get("plot", "") or "").strip()
            if not title and not title_en and not plot:
                continue

            normalized_search_text = normalize_arabic(" ".join([title, title_en, plot]))
            if q not in normalized_search_text:
                continue

            key = title or title_en
            if not key or key in seen:
                continue

            seen.add(key)
            results.append(self._build_result_item(self._fill_missing_details_by_title(row), similarity="-"))
            if n is not None and len(results) >= n:
                break

        return results

    @staticmethod
    def _to_list(value):
        if isinstance(value, np.ndarray):
            return value.tolist()
        if isinstance(value, (list, set, tuple)):
            return list(value)
        if value is None or (isinstance(value, float) and pd.isna(value)):
            return []
        return [value]

    def _format_multivalue(self, value) -> str:
        items = [str(v).strip() for v in self._to_list(value) if str(v).strip()]
        return ", ".join(items)

    def _build_result_item(self, movie_data: Dict, similarity="-") -> Dict:
        title = str(movie_data.get("title", "")).strip()
        search_title = str(movie_data.get("title_en", "") or title).strip()
        genres = self._format_multivalue(movie_data.get("genres", []))
        country = self._format_multivalue(movie_data.get("country", []))
        rating_value = float(movie_data.get("vote_average", 0) or 0)
        release_date = str(movie_data.get("release_date", "") or "").strip() or "غير متوفر"
        raw_new_poster_url = str(movie_data.get("new_poster_url", "") or "").strip()
        raw_poster_url = str(movie_data.get("poster_url", "") or movie_data.get("poster_path", "") or "").strip()
        new_poster_url = normalize_poster_url(raw_new_poster_url) if raw_new_poster_url else ""
        poster_url = normalize_poster_url(raw_new_poster_url or raw_poster_url)
        query = quote(search_title)

        return {
            "title": title,
            "genres": genres,
            "country": country,
            "production": country or "-",
            "votes": str(movie_data.get("vote_count", "") or "").strip() or "-",
            "rating": f"{rating_value:.1f}/10",
            "release_date": release_date,
            "poster_url": poster_url,
            "new_poster_url": new_poster_url or poster_url,
            "google_link": f"https://www.google.com/search?q={query}",
            "imdb_link": f"https://www.imdb.com/find/?q={query}",
            "similarity": similarity,
        }

    def _fill_missing_details_by_title(self, movie_data: Dict) -> Dict:
        """Backfill details (e.g. release date) from Arabic CSV by title."""
        filled = dict(movie_data)
        title_key = normalize_arabic(str(filled.get("title", "")))
        details = self.title_details_map.get(title_key, {})

        if not str(filled.get("release_date", "") or "").strip():
            filled["release_date"] = details.get("release_date", "")
        if not str(filled.get("plot", "") or "").strip():
            filled["plot"] = details.get("plot", "")
        details_new_poster_url = str(details.get("new_poster_url", "") or "").strip()
        details_poster_url = str(details.get("poster_url", "") or "").strip()
        current_poster_url = str(filled.get("poster_url", "") or "").strip()
        if details_new_poster_url:
            filled["new_poster_url"] = details_new_poster_url
            filled["poster_url"] = details_new_poster_url
            return filled
        if details_poster_url and (
            not current_poster_url
            or not current_poster_url.startswith(("http://", "https://"))
        ):
            filled["poster_url"] = details_poster_url

        return filled

    def _from_csv_row(self, row: pd.Series) -> Dict:
        genres = split_multivalue_text(row.get("genres_ar", ""))
        country = split_multivalue_text(row.get("country", ""))
        actors = split_multivalue_text(row.get("actors_ar", ""))
        vote_average = row.get("rate", 0)
        try:
            vote_average = float(vote_average)
        except (TypeError, ValueError):
            vote_average = 0.0

        vote_count = row.get("rate_count", row.get("vote_count", 0))
        try:
            vote_count = float(vote_count)
        except (TypeError, ValueError):
            vote_count = 0.0

        title = str(row.get("name_ar") or row.get("name_eg") or "").strip()
        title_en = str(row.get("name_eg", "") or "").strip()
        search_title = title_en or title

        return {
            "title": title,
            "title_en": title_en,
            "search_title": search_title,
            "genres": genres,
            "country": country,
            "actors": actors,
            "vote_average": vote_average,
            "vote_count": vote_count,
            "release_date": str(row.get("date", "")).strip(),
            "poster_url": str(row.get("poster_url", "")).strip(),
            "new_poster_url": str(row.get("new_poster_url", "")).strip(),
            "plot": str(row.get("plot", "")).strip(),
        }

    def _build_filter_rows(self):
        if self.full_dataset is not None and len(self.full_dataset) > 0:
            for _, row in self.full_dataset.iterrows():
                yield self._from_csv_row(row)
            return

        for _, row in self.metadata.iterrows():
            yield {
                "title": row.get("title", ""),
                "genres": self._to_list(row.get("genres", [])),
                "country": self._to_list(row.get("country", [])),
                "actors": self._to_list(row.get("actors", [])),
                "vote_average": float(row.get("vote_average", 0) or 0),
                "vote_count": float(row.get("vote_count", 0) or 0),
                "release_date": "",
                "poster_url": str(row.get("poster_url", "") or row.get("poster_path", "") or "").strip(),
                "new_poster_url": "",
                "plot": str(row.get("overview", "") or "").strip(),
            }

    def _iter_filter_rows(self):
        if self.filter_rows:
            yield from self.filter_rows
            return
        yield from self._build_filter_rows()

    def find_movie_details(self, title: str) -> Optional[Dict]:
        normalized_title = normalize_arabic(title)
        if not normalized_title:
            return None

        exact_match = None
        partial_match = None
        for movie in self._iter_filter_rows():
            movie_title = str(movie.get("title", "")).strip()
            norm_movie_title = normalize_arabic(movie_title)
            if not norm_movie_title:
                continue
            if norm_movie_title == normalized_title:
                exact_match = movie
                break
            if partial_match is None and (normalized_title in norm_movie_title or norm_movie_title in normalized_title):
                partial_match = movie

        target = exact_match or partial_match
        if not target:
            return None

        search_title = str(target.get("search_title", "") or target.get("title", "") or "").strip()
        query = quote(search_title)

        return {
            "title": target.get("title", ""),
            "genres": self._format_multivalue(target.get("genres", [])) or "-",
            "country": self._format_multivalue(target.get("country", [])) or "-",
            "actors": self._format_multivalue(target.get("actors", [])) or "-",
            "rating": f"{float(target.get('vote_average', 0) or 0):.1f}/10",
            "release_date": str(target.get("release_date", "") or "").strip() or "غير متوفر",
            "plot": str(target.get("plot", "") or "").strip() or "لا يوجد وصف متاح لهذا الفيلم.",
            "poster_url": normalize_poster_url(
                target.get("new_poster_url", "") or target.get("poster_url", "") or target.get("poster_path", "")
            ),
            "new_poster_url": normalize_poster_url(target.get("new_poster_url", "")),
            "google_link": f"https://www.google.com/search?q={query}",
            "imdb_link": f"https://www.imdb.com/find/?q={query}",
        }

    # =========================
    # 🌍 FIND COUNTRY
    # =========================
    def find_country(self, text: str) -> Optional[str]:
        n = normalize_arabic(text)
        if not n:
            return None

        if n in self.country_map:
            return self.country_map[n]

        for key, value in self.country_map.items():
            if n in key or key in n:
                return value

        matches = get_close_matches(n, list(self.country_map.keys()), n=1, cutoff=0.75)
        if matches:
            return self.country_map[matches[0]]

        return None

    def find_actors_in_query(self, text: str, max_count: int = 2) -> List[str]:
        normalized_text = normalize_arabic(text)
        if not normalized_text:
            return []
        compact_text = normalized_text.replace(" ", "")

        matches = []
        # Longest keys first to reduce partial-name false matches.
        actor_keys = sorted(self.actor_map.keys(), key=len, reverse=True)
        for key in actor_keys:
            if key and (key in normalized_text or key in compact_text):
                matches.append(self.actor_map[key])
                if len(matches) >= max_count:
                    break

        return dedupe_names_by_compact(matches)

    # =========================
    # 🎭 GET ACTOR MOVIES
    # =========================
    def get_actor_movies(self, actor_name: str, n: Optional[int] = None):

        results = []

        for m in self._iter_filter_rows():
            actors = set(self._to_list(m.get("actors", [])))

            if actor_name in actors:
                results.append(self._build_result_item(self._fill_missing_details_by_title(m), similarity="-"))

            if n is not None and len(results) >= n:
                break

        return results

    def _movie_has_genres(self, movie_genres, detected_genres: List[str]) -> bool:
        if not detected_genres:
            return True

        movie_genres = self._to_list(movie_genres)

        normalized_movie_genres = {normalize_arabic(g) for g in movie_genres if g}
        compact_movie_genres = {compact_normalized(g) for g in movie_genres if g}

        for genre in detected_genres:
            variants = {normalize_arabic(genre)}
            variants.update(normalize_arabic(v) for v in GENRE_MAP.get(genre, []))
            compact_variants = {compact_normalized(v) for v in variants}

            # Allow flexible matching between close genre forms,
            # e.g. "رومانسي" and "رومانسية".
            matched = any(
                (variant == movie_genre)
                or (variant in movie_genre)
                or (movie_genre in variant)
                for variant in variants
                for movie_genre in normalized_movie_genres
            )
            if not matched:
                matched = any(
                    (variant == movie_genre)
                    or (variant in movie_genre)
                    or (movie_genre in variant)
                    for variant in compact_variants
                    for movie_genre in compact_movie_genres
                )
            if not matched:
                return False

        return True

    def _movie_has_single_genre_only(self, movie_genres, target_genre: str) -> bool:
        """
        Strict mode for single-genre search:
        movie must include the target genre and no other mapped genre.
        """
        movie_genres_list = self._to_list(movie_genres)
        if not movie_genres_list:
            return False

        if not self._movie_has_genres(movie_genres_list, [target_genre]):
            return False

        mapped_genres_in_movie = []
        for map_key in GENRE_MAP:
            if self._movie_has_genres(movie_genres_list, [map_key]):
                mapped_genres_in_movie.append(map_key)

        mapped_genres_in_movie = dedupe_preserve_order(mapped_genres_in_movie)
        return mapped_genres_in_movie == [target_genre]

    def _movie_in_country(self, movie_countries, matched_country: Optional[str]) -> bool:
        if not matched_country:
            return True

        normalized_target = normalize_arabic(matched_country)
        movie_countries_list = self._to_list(movie_countries)
        normalized_countries = {normalize_arabic(c) for c in movie_countries_list if c}

        return normalized_target in normalized_countries

    def _movie_has_actors(self, movie_actors, required_actors: List[str]) -> bool:
        if not required_actors:
            return True

        movie_actors_list = self._to_list(movie_actors)
        movie_actor_set = {a for a in movie_actors_list if a}

        return all(actor in movie_actor_set for actor in required_actors)

    def _movie_in_year(self, movie_release_date, target_year: Optional[int]) -> bool:
        if target_year is None:
            return True

        year_match = re.search(r"(19\d{2}|20\d{2})", str(movie_release_date or ""))
        if not year_match:
            return False

        return int(year_match.group(1)) == target_year

    def _movie_matches_rating(self, movie_rating, min_rating: Optional[float]) -> bool:
        if min_rating is None:
            return True
        try:
            rating_value = float(movie_rating or 0)
        except (TypeError, ValueError):
            rating_value = 0.0
        return rating_value >= min_rating

    # =========================
    # 🎯 MAIN LOGIC
    # =========================
    def get_recommendations(self, query: str, n: Optional[int] = None):

        normalized_query = normalize_arabic(query)
        detected_genres = extract_genres(query)
        matched_title = self.find_movie(query)
        matched_actors = self.find_actors_in_query(query, max_count=2)
        matched_actor = None
        matched_country = self.find_country(query)
        matched_year = extract_year(query)
        matched_min_rating = extract_min_rating(query)

        if not matched_actors and matched_actor:
            matched_actors = [matched_actor]

        # Try actor detection again after removing genre terms/stop words
        # so mixed input like "drama action tom hanks" still works.
        if not matched_actor:
            without_genres = strip_genre_terms(query, detected_genres)
            actor_candidate = clean_actor_query(without_genres)
            if actor_candidate:
                matched_actor = self.find_actor(actor_candidate)
                if matched_actor and matched_actor not in matched_actors:
                    matched_actors.append(matched_actor)
                if len(matched_actors) < 2:
                    more_actors = self.find_actors_in_query(actor_candidate, max_count=2)
                    for actor_name in more_actors:
                        if actor_name not in matched_actors:
                            matched_actors.append(actor_name)
                        if len(matched_actors) >= 2:
                            break
                matched_country = matched_country or self.find_country(actor_candidate)

        matched_actors = dedupe_names_by_compact(matched_actors)[:2]
        primary_actor = matched_actors[0] if matched_actors else None

        # If the query contains explicit filters (genre/country/actor), avoid
        # treating a loose title match as the primary intent.
        if matched_title and (
            detected_genres
            or matched_country
            or primary_actor
            or matched_year is not None
            or matched_min_rating is not None
        ):
            if normalize_arabic(matched_title) != normalized_query:
                matched_title = None

        # ================= 🎭 ACTOR ONLY =================
        if matched_actors and not matched_title:
            results = []
            for m in self._iter_filter_rows():
                if not self._movie_has_actors(m.get("actors", []), matched_actors):
                    continue
                if detected_genres and not self._movie_has_genres(m.get("genres", []), detected_genres):
                    continue
                if not self._movie_in_country(m.get("country", []), matched_country):
                    continue
                if not self._movie_in_year(m.get("release_date", ""), matched_year):
                    continue
                if not self._movie_matches_rating(m.get("vote_average", 0), matched_min_rating):
                    continue

                results.append(self._build_result_item(self._fill_missing_details_by_title(m), similarity="-"))

                if n is not None and len(results) >= n:
                    break

            return {
                "query_actor": ", ".join(matched_actors),
                "query_country": matched_country,
                "recommendations": results
            }

        # ================= 🎬 MOVIE FOUND =================
        if matched_title:

            idx = self.title_to_idx[matched_title]

            prob_scores = score_all_similarities(self.rf_model, self.embeddings, idx)
            sim_scores = sorted(
                [(i, float(prob_scores[i])) for i in range(len(prob_scores)) if i != idx],
                key=lambda x: x[1],
                reverse=True,
            )

            max_total = n if n is not None else 24
            max_total = max(1, min(max_total, 200))
            similar_slots = max(0, max_total - 1)

            results = []

            movie = self.metadata.iloc[idx]
            results.append(self._build_result_item(self._fill_missing_details_by_title({
                "title": movie.get("title", ""),
                "genres": movie.get("genres", []),
                "country": movie.get("country", []),
                "vote_average": movie.get("vote_average", 0),
                "vote_count": float(movie.get("vote_count", 0) or 0),
                "release_date": movie.get("release_date", ""),
                "poster_url": movie.get("poster_url", "") or movie.get("poster_path", ""),
            }), similarity=1.0))

            candidates = []

            for i, score in sim_scores:
                if not similar_slots:
                    break

                m = self.metadata.iloc[i]

                # 🎭 Filter by actor
                if matched_actors and not self._movie_has_actors(m.get("actors", []), matched_actors):
                    continue

                # 🎭 Filter by genres
                if detected_genres:
                    if not self._movie_has_genres(m.get("genres", []), detected_genres):
                        continue

                # 🌍 Filter by country
                if not self._movie_in_country(m.get("country", []), matched_country):
                    continue
                # 📅 Filter by year (works only when release date exists)
                if not self._movie_in_year(m.get("release_date", ""), matched_year):
                    continue
                # ⭐ Filter by minimum rating
                if not self._movie_matches_rating(m.get("vote_average", 0), matched_min_rating):
                    continue

                candidates.append({
                    "title": m.get("title", ""),
                    "genres": m.get("genres", []),
                    "country": m.get("country", []),
                    "actors": m.get("actors", []),
                    "vote_average": m.get("vote_average", 0),
                    "vote_count": float(m.get("vote_count", 0) or 0),
                    "release_date": m.get("release_date", ""),
                    "poster_url": m.get("poster_url", "") or m.get("poster_path", ""),
                    "plot": m.get("overview", ""),
                    "similarity": float(score),
                })

                if len(candidates) >= similar_slots * 6:
                    break

            ranked = annotate_and_select_similar(candidates, similar_slots, pool_multiplier=4)

            for row in ranked:
                sim_value = row.pop("similarity", 0.0)
                row.pop("_rank_score", None)
                results.append(self._build_result_item(
                    self._fill_missing_details_by_title(row),
                    similarity=float(sim_value),
                ))

            return {
                "query_movie": matched_title,
                "recommendations": results
            }

        # ================= 🎭 GENRE ONLY =================
        if detected_genres:

            results = []

            for m in self._iter_filter_rows():

                if not self._movie_has_genres(m.get("genres", []), detected_genres):
                    continue

                if matched_actors and not self._movie_has_actors(m.get("actors", []), matched_actors):
                    continue

                if not self._movie_in_country(m.get("country", []), matched_country):
                    continue
                if not self._movie_in_year(m.get("release_date", ""), matched_year):
                    continue
                if not self._movie_matches_rating(m.get("vote_average", 0), matched_min_rating):
                    continue

                results.append(self._build_result_item(self._fill_missing_details_by_title(m), similarity="-"))

                if n is not None and len(results) >= n:
                    break

            return {
                "query_movie": query,
                "recommendations": results
            }

        # ================= 🌍 COUNTRY ONLY =================
        if matched_country:
            results = []

            for m in self._iter_filter_rows():
                if not self._movie_in_country(m.get("country", []), matched_country):
                    continue
                if not self._movie_in_year(m.get("release_date", ""), matched_year):
                    continue
                if not self._movie_matches_rating(m.get("vote_average", 0), matched_min_rating):
                    continue

                results.append(self._build_result_item(self._fill_missing_details_by_title(m), similarity="-"))

                if n is not None and len(results) >= n:
                    break

            return {
                "query_movie": query,
                "recommendations": results
            }

        # ================= 📅 YEAR ONLY =================
        if matched_year is not None:
            results = []

            for m in self._iter_filter_rows():
                if not self._movie_in_year(m.get("release_date", ""), matched_year):
                    continue

                results.append(self._build_result_item(self._fill_missing_details_by_title(m), similarity="-"))

                if n is not None and len(results) >= n:
                    break

            return {
                "query_movie": query,
                "recommendations": results
            }

        # ================= ⭐ RATING ONLY =================
        if matched_min_rating is not None:
            results = []

            for m in self._iter_filter_rows():
                if not self._movie_matches_rating(m.get("vote_average", 0), matched_min_rating):
                    continue

                results.append(self._build_result_item(self._fill_missing_details_by_title(m), similarity="-"))

                if n is not None and len(results) >= n:
                    break

            return {
                "query_movie": query,
                "recommendations": results
            }

        text_results = self._movie_text_search_results(query, n)
        if text_results:
            return {
                "query_movie": query,
                "recommendations": text_results
            }

        return {
            "error": "Movie, Actor, Genre, Country, Year, or Rating not found",
            "suggestions": self.search_movies(query)
        }


# =========================
# 🚀 LOAD HANDLER
# =========================
def _load_model():
    global _RECOMMENDER
    model_dir = getattr(settings, "MODEL_DIR", "models")
    _RECOMMENDER = MovieRecommender(model_dir)


def _get_recommender():
    global _RECOMMENDER

    if _RECOMMENDER is None:
        thread = threading.Thread(target=_load_model, daemon=True)
        thread.start()
        return None

    return _RECOMMENDER


# =========================
# 🌐 VIEWS
# =========================
@require_http_methods(["GET", "POST"])
def main(request):

    rec = _get_recommender()

    if rec is None:
        return render(request, "recommender/index.html", {"loading": True})

    if request.method == "GET":
        return render(request, "recommender/index.html")

    name = request.POST.get("movie_name", "")

    result = rec.get_recommendations(name)

    if "error" in result:
        return render(request, "recommender/index.html", result)

    return render(request, "recommender/result.html", {
        "input_movie_name": result.get("query_movie") or result.get("query_actor"),
        "recommended_movies": result["recommendations"],
        "total_recommendations": len(result["recommendations"]),
    })


@require_http_methods(["GET"])
def search_movies(request):
    if not request.user.is_authenticated:
        return JsonResponse(
            {"movies": [], "error": "Authentication required.", "code": "auth_required"},
            status=401,
        )

    rec = _get_recommender()

    if rec is None:
        return JsonResponse({"movies": []})

    q = request.GET.get("q", "")
    return JsonResponse({"movies": rec.search_movies(q)})


@require_http_methods(["GET"])
def movie_details(request):
    rec = _get_recommender()
    if rec is None:
        return render(request, "recommender/index.html", {"loading": True})

    title = request.GET.get("title", "").strip()
    if not title:
        return render(request, "recommender/index.html", {"error_message": "اسم الفيلم غير موجود."})

    details = rec.find_movie_details(title)
    if not details:
        return render(request, "recommender/index.html", {"error_message": "لم يتم العثور على تفاصيل الفيلم."})

    return render(request, "recommender/movie_details.html", {"movie": details})


@require_http_methods(["GET"])
def poster_proxy(request):
    poster_url = request.GET.get("url", "").strip()
    if not poster_url:
        return HttpResponseBadRequest("Missing poster URL")

    if not (poster_url.startswith("http://") or poster_url.startswith("https://")):
        return HttpResponseBadRequest("Invalid poster URL")

    try:
        req = Request(
            poster_url,
            headers={
                "User-Agent": "Mozilla/5.0",
                "Accept": "image/webp,image/apng,image/*,*/*;q=0.8",
                "Referer": "https://www.google.com/",
            },
        )
        with urlopen(req, timeout=10) as response:
            content = response.read()
            content_type = response.headers.get("Content-Type", "image/jpeg")
            return HttpResponse(content, content_type=content_type)
    except (HTTPError, URLError, TimeoutError):
        # CDN TLS/SNI often works in the browser but not from the server; redirect there.
        return HttpResponseRedirect(poster_url)
