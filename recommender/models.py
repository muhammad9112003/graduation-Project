from __future__ import annotations

from django.conf import settings
from django.db import models


class MovieComment(models.Model):
    movie_title = models.CharField(max_length=512, db_index=True)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="movie_comments")
    text = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:  # pragma: no cover
        return f"{self.movie_title} - {self.user_id}"


class MovieRating(models.Model):
    movie_title = models.CharField(max_length=512, db_index=True)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="movie_ratings")
    rating = models.PositiveSmallIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["movie_title", "user"], name="unique_movie_rating_per_user"),
            models.CheckConstraint(condition=models.Q(rating__gte=1) & models.Q(rating__lte=10), name="rating_1_to_10"),
        ]

    def __str__(self) -> str:  # pragma: no cover
        return f"{self.movie_title} - {self.user_id} ({self.rating})"
