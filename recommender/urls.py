from django.urls import path
from . import http_api, views

app_name = 'recommender'

urlpatterns = [
    path('', views.main, name='main'),
    path('api/search/', views.search_movies, name='search_movies'),
    path('api/health/', http_api.api_health, name='api_health'),
    path('api/recommend/', http_api.api_recommend, name='api_recommend'),
    path('api/taste-profile/', http_api.api_taste_profile, name='api_taste_profile'),
    path('api/trending/', http_api.api_trending, name='api_trending'),
    path('api/movie/', http_api.api_movie_detail, name='api_movie_detail'),
    path('api/movie/interactions/', http_api.api_movie_interactions, name='api_movie_interactions'),
    path('api/movie/comment/', http_api.api_movie_comment_create, name='api_movie_comment_create'),
    path('api/movie/rating/', http_api.api_movie_rating_set, name='api_movie_rating_set'),
    path('api/auth/bootstrap/', http_api.auth_bootstrap, name='api_auth_bootstrap'),
    path('api/auth/register/', http_api.auth_register, name='api_auth_register'),
    path('api/auth/login/', http_api.auth_login, name='api_auth_login'),
    path('api/auth/logout/', http_api.auth_logout, name='api_auth_logout'),
    path('api/auth/me/', http_api.auth_me, name='api_auth_me'),
    path('movie-details/', views.movie_details, name='movie_details'),
    path('poster-proxy/', views.poster_proxy, name='poster_proxy'),
]
