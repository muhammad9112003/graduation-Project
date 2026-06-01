"""
JSON API endpoints consumed by the Vite SPA (auth, recommendations, health).
"""
from __future__ import annotations

import json
import logging
import re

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
