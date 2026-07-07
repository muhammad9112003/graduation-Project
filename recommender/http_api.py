"""
JSON API endpoints consumed by the Vite SPA (auth, recommendations, health).
"""
from __future__ import annotations

import json
import logging
import math
import re
from collections import Counter

from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db.models import Avg, Count
from django.db import transaction
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_http_methods

from .views import _get_recommender
from .models import MovieComment, MovieRating

logger = logging.getLogger(__name__)

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
USERNAME_RE = re.compile(r"^[a-zA-Z0-9_]{3,150}$")
PASSWORD_COMPLEXITY_RE = re.compile(
    r"^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,128}$"
)

TASTE_SIGNALS = {
    "mood:slow": {"genres": ["دراما", "رومانسي"]},
    "mood:adrenaline": {"genres": ["اكشن", "اثارة"]},
    "mood:laugh": {"genres": ["كوميدي"]},
    "mood:mystery": {"genres": ["غموض", "اثارة"]},
    "pace:fast": {"genres": ["اكشن", "اثارة"]},
    "pace:balanced": {"genres": ["دراما"]},
    "pace:slow": {"genres": ["دراما", "رومانسي"]},
    "conflict:love": {"genres": ["رومانسي", "دراما"]},
    "conflict:crime": {"genres": ["جريمة", "غموض"]},
    "conflict:family": {"genres": ["دراما", "كوميدي"]},
    "conflict:survival": {"genres": ["اثارة", "اكشن"]},
    "ending:hopeful": {"genres": ["كوميدي", "رومانسي"]},
    "ending:bittersweet": {"genres": ["دراما"]},
    "ending:twist": {"genres": ["غموض", "اثارة"]},
    "ending:open": {"genres": ["دراما", "غموض"]},
    "dark:light": {"genres": ["كوميدي", "رومانسي"]},
    "dark:medium": {"genres": ["دراما", "اثارة"]},
    "dark:heavy": {"genres": ["جريمة", "رعب", "اثارة"]},
    "humor:dry": {"genres": ["كوميدي", "دراما"]},
    "humor:social": {"genres": ["كوميدي"]},
    "style:real": {"genres": ["دراما"]},
    "style:fantasy": {"genres": ["خيال", "خيال علمي"]},
    "style:gritty": {"genres": ["جريمة", "اثارة"]},
    "night:friends": {"genres": ["كوميدي", "اكشن"]},
    "night:family": {"genres": ["كوميدي", "دراما"]},
    "night:date": {"genres": ["رومانسي", "دراما"]},
    "scare:psych": {"genres": ["غموض", "اثارة"]},
    "scare:horror": {"genres": ["رعب"]},
    "scale:intimate": {"genres": ["دراما", "رومانسي"]},
    "scale:epic": {"genres": ["اكشن", "خيال"]},
    "rewatch:comfort": {"genres": ["كوميدي", "رومانسي"]},
    "rewatch:mind": {"genres": ["غموض", "خيال علمي"]},
    "rewatch:emotion": {"genres": ["دراما"]},
}

GENRE_LABELS = {
    "اكشن": "Action",
    "اثارة": "Thriller",
    "جريمة": "Crime",
    "دراما": "Drama",
    "رومانسي": "Romance",
    "كوميدي": "Comedy",
    "رعب": "Horror",
    "غموض": "Mystery",
    "خيال": "Fantasy",
    "خيال علمي": "Sci-Fi",
}


def _auth_required_response():
    return JsonResponse(
        {"error": "Authentication required.", "code": "auth_required"},
        status=401,
    )


def _read_json(request):
    try:
        return json.loads(request.body.decode("utf-8") or "{}")
    except json.JSONDecodeError:
        return None


def _parse_year(value) -> int:
    match = re.search(r"(19\d{2}|20\d{2})", str(value or ""))
    return int(match.group(1)) if match else 0


def _rating_float(value) -> float:
    try:
        return float(value or 0)
    except (TypeError, ValueError):
        return 0.0


def _vote_float(value) -> float:
    try:
        return float(value or 0)
    except (TypeError, ValueError):
        return 0.0


def _extract_taste_signals(answers):
    genre_scores: Counter[str] = Counter()
    country_scores: Counter[str] = Counter()
    era_scores: Counter[str] = Counter()
    min_rating = 0.0

    for answer in answers if isinstance(answers, list) else []:
        if isinstance(answer, dict):
            value = str(answer.get("value", "")).strip()
        else:
            value = str(answer or "").strip()

        if not value:
            continue

        if value.startswith("genre:"):
            genre_scores[value.split(":", 1)[1]] += 2
        elif value.startswith("country:"):
            country = value.split(":", 1)[1]
            if country and country != "any":
                country_scores[country] += 2
        elif value.startswith("era:"):
            era_scores[value.split(":", 1)[1]] += 2
        elif value.startswith("rating:"):
            min_rating = max(min_rating, _rating_float(value.split(":", 1)[1]))

        signal = TASTE_SIGNALS.get(value, {})
        for genre in signal.get("genres", []):
            genre_scores[genre] += 1
        for country in signal.get("countries", []):
            country_scores[country] += 1
        if signal.get("era"):
            era_scores[signal["era"]] += 1

    return genre_scores, country_scores, era_scores, min_rating


def _movie_row_score(rec, row, genre_scores, country_scores, era_scores, min_rating: float) -> float:
    score = 0.0
    for genre, weight in genre_scores.items():
        if rec._movie_has_genres(row.get("genres", []), [genre]):
            score += 7.0 * weight

    if country_scores:
        row_countries = {str(c).strip().lower() for c in rec._to_list(row.get("country", [])) if str(c).strip()}
        for country, weight in country_scores.items():
            if str(country).strip().lower() in row_countries:
                score += 4.0 * weight

    rating = _rating_float(row.get("vote_average", 0))
    if min_rating and rating < min_rating:
        score -= (min_rating - rating) * 5.0
    score += rating * 1.25
    score += min(math.log1p(_vote_float(row.get("vote_count", 0))), 9.0) * 0.6

    year = _parse_year(row.get("release_date", "") or row.get("date", ""))
    if year:
        if era_scores.get("recent"):
            score += max(0, year - 2008) * 0.18
        if era_scores.get("classic"):
            score += max(0, 2005 - year) * 0.08
        if era_scores.get("modern") and 2005 <= year <= 2018:
            score += 2.0

    return score


def _select_seed_title_for_taste(rec, genre_scores, country_scores, era_scores, min_rating: float) -> str:
    best_title = ""
    best_score = -1e18

    if getattr(rec, "metadata", None) is not None:
        for _, row in rec.metadata.iterrows():
            title = str(row.get("title", "") or "").strip()
            if not title or title not in rec.title_to_idx:
                continue
            score = _movie_row_score(rec, row, genre_scores, country_scores, era_scores, min_rating)
            if score > best_score:
                best_score = score
                best_title = title

    if best_title:
        return best_title

    try:
        return next(iter(rec.title_to_idx.keys()))
    except StopIteration:
        return ""


def _profile_name(genre_scores) -> str:
    top = [GENRE_LABELS.get(name, name) for name, _ in genre_scores.most_common(2)]
    if len(top) >= 2:
        return f"{top[0]} / {top[1]} Explorer"
    if top:
        return f"{top[0]} Explorer"
    return "Balanced Movie Explorer"


def _profile_traits(genre_scores, country_scores, era_scores, min_rating: float):
    traits = [GENRE_LABELS.get(name, name) for name, _ in genre_scores.most_common(4)]
    if country_scores:
        traits.append(country_scores.most_common(1)[0][0])
    if era_scores:
        era = era_scores.most_common(1)[0][0]
        traits.append({"recent": "New releases", "classic": "Classics", "modern": "Modern picks"}.get(era, era))
    if min_rating:
        traits.append(f"{min_rating:.0f}+ rating")
    return traits[:6]


def _trending_rows(rec, kind: str, limit: int):
    rows = []
    for row in rec._iter_filter_rows():
        title = str(row.get("title", "") or "").strip()
        if not title:
            continue
        rating = _rating_float(row.get("vote_average", 0))
        votes = _vote_float(row.get("vote_count", 0))
        year = _parse_year(row.get("release_date", ""))
        if kind == "new":
            score = year * 10.0 + rating + min(math.log1p(votes), 8.0) * 0.2
        else:
            score = rating * 10.0 + min(math.log1p(votes), 10.0) + year * 0.01
        rows.append((score, row))

    rows.sort(key=lambda item: item[0], reverse=True)
    output = []
    seen = set()
    for _, row in rows:
        item = rec._build_result_item(rec._fill_missing_details_by_title(row), similarity="-")
        key = str(item.get("title", "")).strip().lower()
        if not key or key in seen:
            continue
        seen.add(key)
        output.append(item)
        if len(output) >= limit:
            break
    return output


@ensure_csrf_cookie
@require_http_methods(["GET"])
def auth_bootstrap(request):
    return JsonResponse({"csrfToken": get_token(request)})


@require_http_methods(["POST"])
def auth_register(request):
    payload = _read_json(request)
    if not isinstance(payload, dict):
        return JsonResponse({"errors": {"_global": ["Invalid JSON body."]}}, status=400)

    username = str(payload.get("username", "")).strip()
    email = str(payload.get("email", "")).strip()
    password = str(payload.get("password", ""))
    password2 = str(payload.get("password_confirm", ""))

    errors: dict[str, list[str]] = {}
    if not USERNAME_RE.match(username):
        errors.setdefault("username", []).append(
            "Username must be 3–150 characters and use only letters, numbers, or underscores."
        )
    if email and not EMAIL_RE.match(email):
        errors.setdefault("email", []).append("Enter a valid email address.")
    if not PASSWORD_COMPLEXITY_RE.match(password):
        errors.setdefault("password", []).append(
            "Password must be 8–128 characters and include upper, lower, number, and symbol."
        )
    if password != password2:
        errors.setdefault("password_confirm", []).append("Passwords do not match.")
    if errors:
        return JsonResponse({"errors": errors}, status=400)

    if User.objects.filter(username__iexact=username).exists():
        return JsonResponse({"errors": {"username": ["Username is already taken."]}}, status=400)
    if email and User.objects.filter(email__iexact=email).exists():
        return JsonResponse({"errors": {"email": ["Email is already registered."]}}, status=400)

    user = User(username=username, email=email)
    try:
        validate_password(password, user=user)
    except ValidationError as exc:
        return JsonResponse({"errors": {"password": list(exc.messages)}}, status=400)

    with transaction.atomic():
        user.set_password(password)
        user.save()

    login(request, user)
    return JsonResponse({"ok": True, "user": {"username": user.username, "email": user.email or ""}})


@require_http_methods(["POST"])
def auth_login(request):
    payload = _read_json(request)
    if not isinstance(payload, dict):
        return JsonResponse({"errors": {"_global": ["Invalid JSON body."]}}, status=400)

    username = str(payload.get("username", "")).strip()
    password = str(payload.get("password", ""))
    if not username or not password:
        return JsonResponse({"errors": {"_global": ["Username and password are required."]}}, status=400)
    if len(username) > 150 or len(password) > 128:
        return JsonResponse({"errors": {"_global": ["Invalid credentials."]}}, status=400)

    user = authenticate(request, username=username, password=password)
    if user is None:
        return JsonResponse({"errors": {"_global": ["Invalid username or password."]}}, status=401)

    login(request, user)
    return JsonResponse({"ok": True, "user": {"username": user.username, "email": user.email or ""}})


@require_http_methods(["POST"])
def auth_logout(request):
    logout(request)
    return JsonResponse({"ok": True})


@require_http_methods(["GET"])
def auth_me(request):
    user = request.user
    if user.is_authenticated:
        return JsonResponse(
            {"authenticated": True, "user": {"username": user.username, "email": user.email or ""}}
        )
    return JsonResponse({"authenticated": False})


@require_http_methods(["POST"])
def api_recommend(request):
    if not request.user.is_authenticated:
        return _auth_required_response()

    rec = _get_recommender()
    if rec is None:
        return JsonResponse({"loading": True, "detail": "Model is loading, retry shortly."}, status=503)

    payload = _read_json(request)
    if not isinstance(payload, dict):
        return JsonResponse({"errors": ["Invalid JSON body."]}, status=400)

    query = str(payload.get("query", "")).strip()
    if not query:
        return JsonResponse({"errors": ["`query` is required."]}, status=400)

    limit = payload.get("limit", 24)
    try:
        limit = int(limit)
    except (TypeError, ValueError):
        limit = 24
    limit = max(1, min(limit, 200))

    result = rec.get_recommendations(query, n=limit)
    if "error" in result:
        return JsonResponse(result, status=400)
    return JsonResponse(result)


@require_http_methods(["POST"])
def api_taste_profile(request):
    if not request.user.is_authenticated:
        return _auth_required_response()

    rec = _get_recommender()
    if rec is None:
        return JsonResponse({"loading": True, "detail": "Model is loading, retry shortly."}, status=503)

    payload = _read_json(request)
    if not isinstance(payload, dict):
        return JsonResponse({"errors": ["Invalid JSON body."]}, status=400)

    answers = payload.get("answers", [])
    limit = payload.get("limit", 20)
    try:
        limit = int(limit)
    except (TypeError, ValueError):
        limit = 20
    limit = max(1, min(limit, 80))

    genre_scores, country_scores, era_scores, min_rating = _extract_taste_signals(answers)
    seed_title = _select_seed_title_for_taste(rec, genre_scores, country_scores, era_scores, min_rating)
    if not seed_title:
        return JsonResponse({"error": "No seed movie available."}, status=400)

    result = rec.get_recommendations(seed_title, n=limit)
    recommendations = result.get("recommendations", []) if "error" not in result else []

    return JsonResponse(
        {
            "profile": {
                "name": _profile_name(genre_scores),
                "seed_movie": seed_title,
                "traits": _profile_traits(genre_scores, country_scores, era_scores, min_rating),
                "model": getattr(rec, "model_type", "") or "RandomForest",
            },
            "recommendations": recommendations,
        }
    )


@require_http_methods(["GET"])
def api_trending(request):
    if not request.user.is_authenticated:
        return _auth_required_response()

    rec = _get_recommender()
    if rec is None:
        return JsonResponse({"loading": True, "detail": "Model is loading, retry shortly."}, status=503)

    kind = request.GET.get("kind", "top").strip().lower()
    if kind not in {"top", "new"}:
        kind = "top"
    try:
        limit = int(request.GET.get("limit", "20"))
    except (TypeError, ValueError):
        limit = 20
    limit = max(1, min(limit, 80))

    return JsonResponse({"kind": kind, "movies": _trending_rows(rec, kind, limit)})


@require_http_methods(["GET"])
def api_health(request):
    rec = _get_recommender()
    if rec is None:
        return JsonResponse({"status": "loading", "model_loaded": False})

    try:
        loaded = (
            rec.metadata is not None
            and rec.embeddings is not None
            and rec.rf_model is not None
        )
        count = int(len(rec.metadata)) if loaded else 0
        metrics = getattr(rec, "model_metrics", {}) or {}
        model_type = getattr(rec, "model_type", "") or ""
    except Exception:  # pragma: no cover - defensive
        logger.exception("Health check failed while inspecting recommender")
        loaded = False
        count = 0
        metrics = {}
        model_type = ""

    status = "healthy" if loaded else "degraded"
    return JsonResponse({
        "status": status,
        "model_loaded": loaded,
        "movies_loaded": count,
        "model_type": model_type,
        "accuracy": metrics.get("accuracy"),
        "f1": metrics.get("f1"),
    })


@require_http_methods(["GET"])
def api_movie_detail(request):
    rec = _get_recommender()
    if rec is None:
        return JsonResponse({"loading": True}, status=503)

    title = request.GET.get("title", "").strip()
    if not title:
        return JsonResponse({"error": "title is required"}, status=400)

    details = rec.find_movie_details(title)
    if not details:
        return JsonResponse({"error": "not found"}, status=404)
    return JsonResponse(details)


@require_http_methods(["GET"])
def api_movie_interactions(request):
    title = request.GET.get("title", "").strip()
    if not title:
        return JsonResponse({"error": "title is required"}, status=400)

    comments_qs = (
        MovieComment.objects.filter(movie_title=title)
        .select_related("user")
        .only("id", "movie_title", "text", "created_at", "user__username")
    )
    comments = [
        {
            "id": c.id,
            "user": {"username": c.user.username},
            "text": c.text,
            "created_at": c.created_at.isoformat(),
        }
        for c in comments_qs[:200]
    ]

    rating_stats = MovieRating.objects.filter(movie_title=title).aggregate(
        avg=Avg("rating"), count=Count("id")
    )
    avg_rating = rating_stats.get("avg")
    rating_count = int(rating_stats.get("count") or 0)

    my_rating = None
    if request.user.is_authenticated:
        my_rating = (
            MovieRating.objects.filter(movie_title=title, user=request.user)
            .values_list("rating", flat=True)
            .first()
        )

    return JsonResponse(
        {
            "comments": comments,
            "rating": {
                "avg": float(avg_rating) if avg_rating is not None else None,
                "count": rating_count,
                "mine": int(my_rating) if my_rating is not None else None,
            },
        }
    )


@require_http_methods(["POST"])
def api_movie_comment_create(request):
    if not request.user.is_authenticated:
        return _auth_required_response()

    payload = _read_json(request)
    if not isinstance(payload, dict):
        return JsonResponse({"errors": ["Invalid JSON body."]}, status=400)

    title = str(payload.get("title", "")).strip()
    text = str(payload.get("text", "")).strip()
    if not title:
        return JsonResponse({"errors": ["`title` is required."]}, status=400)
    if not text:
        return JsonResponse({"errors": ["`text` is required."]}, status=400)
    if len(text) > 2000:
        return JsonResponse({"errors": ["Comment is too long (max 2000 chars)."]}, status=400)

    comment = MovieComment.objects.create(movie_title=title, user=request.user, text=text)
    return JsonResponse(
        {
            "ok": True,
            "comment": {
                "id": comment.id,
                "user": {"username": request.user.username},
                "text": comment.text,
                "created_at": comment.created_at.isoformat(),
            },
        },
        status=201,
    )


@require_http_methods(["POST"])
def api_movie_rating_set(request):
    if not request.user.is_authenticated:
        return _auth_required_response()

    payload = _read_json(request)
    if not isinstance(payload, dict):
        return JsonResponse({"errors": ["Invalid JSON body."]}, status=400)

    title = str(payload.get("title", "")).strip()
    rating = payload.get("rating")
    if not title:
        return JsonResponse({"errors": ["`title` is required."]}, status=400)

    try:
        rating_int = int(rating)
    except (TypeError, ValueError):
        return JsonResponse({"errors": ["`rating` must be an integer 1..10."]}, status=400)

    if rating_int < 1 or rating_int > 10:
        return JsonResponse({"errors": ["`rating` must be between 1 and 10."]}, status=400)

    MovieRating.objects.update_or_create(
        movie_title=title,
        user=request.user,
        defaults={"rating": rating_int},
    )

    rating_stats = MovieRating.objects.filter(movie_title=title).aggregate(
        avg=Avg("rating"), count=Count("id")
    )
    avg_rating = rating_stats.get("avg")
    rating_count = int(rating_stats.get("count") or 0)

    return JsonResponse(
        {
            "ok": True,
            "rating": {
                "avg": float(avg_rating) if avg_rating is not None else None,
                "count": rating_count,
                "mine": rating_int,
            },
        }
    )
