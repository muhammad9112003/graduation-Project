import { motion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import {
  createMovieCommentRequest,
  movieDetailRequest,
  movieInteractionsRequest,
  onPosterImageError,
  preferredPosterUrl,
  posterImageUrl,
  recommendRequest,
  setMovieRatingRequest,
  type MovieDetail,
  type MovieInteractions,
} from '../lib/api'
import { loginPathWithNext } from '../lib/authRedirect'
import { formatSimilarity, type MovieResult } from '../lib/movie'

function safeText(value: unknown, fallback = '-') {
  const text = String(value ?? '').trim()
  return text ? text : fallback
}

function formatDateLabel(value: string) {
  const text = (value ?? '').trim()
  if (!text || text === 'غير متوفر') return 'Release date: —'
  return `Release date: ${text}`
}

export function MovieDetailPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const title = (searchParams.get('title') ?? '').trim()

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [movie, setMovie] = useState<MovieDetail | null>(null)

  const [interactions, setInteractions] = useState<MovieInteractions | null>(null)
  const [loadingInteractions, setLoadingInteractions] = useState(false)
  const [relatedMovies, setRelatedMovies] = useState<MovieResult[]>([])
  const [relatedLoading, setRelatedLoading] = useState(false)
  const [commentText, setCommentText] = useState('')
  const [submittingComment, setSubmittingComment] = useState(false)
  const [ratingBusy, setRatingBusy] = useState(false)

  const actorsList = useMemo(() => {
    return (movie?.actors ?? '')
      .split(',')
      .map((actor) => actor.trim())
      .filter(Boolean)
  }, [movie?.actors])

  const poster = useMemo(
    () => posterImageUrl(preferredPosterUrl(movie)),
    [movie?.new_poster_url, movie?.poster_url],
  )

  useEffect(() => {
    if (!title) {
      setLoading(false)
      setError('Missing movie title.')
      setMovie(null)
      return
    }

    let cancelled = false
    setLoading(true)
    setError(null)
    setMovie(null)
    setInteractions(null)

    void (async () => {
      const { ok, data } = await movieDetailRequest(title)
      if (cancelled) return
      setLoading(false)
      if (!ok) {
        setError('Unable to load movie details.')
        return
      }
      setMovie(data as MovieDetail)
    })()

    return () => {
      cancelled = true
    }
  }, [title])

  useEffect(() => {
    if (!title) return
    let cancelled = false
    setLoadingInteractions(true)
    void (async () => {
      const { ok, data } = await movieInteractionsRequest(title)
      if (cancelled) return
      setLoadingInteractions(false)
      if (!ok) return
      setInteractions(data as MovieInteractions)
    })()
    return () => {
      cancelled = true
    }
  }, [title])

  useEffect(() => {
    if (!movie?.title) return

    let cancelled = false
    setRelatedLoading(true)
    setRelatedMovies([])

    void (async () => {
      const { ok, data } = await recommendRequest(movie.title, 8)
      if (cancelled) return
      setRelatedLoading(false)
      if (!ok) return
      const payload = data as { recommendations?: MovieResult[] }
      setRelatedMovies((payload.recommendations ?? []).filter((item) => item.title !== movie.title))
    })()

    return () => {
      cancelled = true
    }
  }, [movie])

  async function refreshInteractions() {
    if (!title) return
    const { ok, data } = await movieInteractionsRequest(title)
    if (!ok) return
    setInteractions(data as MovieInteractions)
  }

  async function submitComment() {
    if (!title) return
    const text = commentText.trim()
    if (!text) return
    if (!user) {
      navigate(loginPathWithNext(`/movie?title=${encodeURIComponent(title)}`, 'search'))
      return
    }
    setSubmittingComment(true)
    const { ok } = await createMovieCommentRequest(title, text)
    setSubmittingComment(false)
    if (!ok) return
    setCommentText('')
    await refreshInteractions()
  }

  async function setRating(next: number) {
    if (!title) return
    if (!user) {
      navigate(loginPathWithNext(`/movie?title=${encodeURIComponent(title)}`, 'search'))
      return
    }
    setRatingBusy(true)
    const { ok, data } = await setMovieRatingRequest(title, next)
    setRatingBusy(false)
    if (!ok) return
    const payload = data as { rating?: MovieInteractions['rating'] }
    if (payload.rating) {
      setInteractions((prev) => (prev ? { ...prev, rating: payload.rating! } : prev))
    } else {
      await refreshInteractions()
    }
  }

  return (
    <div className="movie-detail">
      <div className="movie-detail__ambient movie-detail__ambient--one" aria-hidden />
      <div className="movie-detail__ambient movie-detail__ambient--two" aria-hidden />
      <motion.header
        className="movie-detail__header"
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      >
        <button type="button" className="movie-detail__back" onClick={() => navigate(-1)}>
          <span aria-hidden>←</span> Back
        </button>
        <Link to="/" className="movie-detail__brand">
          <span className="movie-detail__brand-mark">CG</span>
          <span>CineMind</span>
        </Link>
      </motion.header>

      <div className="movie-detail__inner">
        {loading ? (
          <div className="glass-card movie-detail__panel" style={{ padding: 26 }}>
            Loading…
          </div>
        ) : null}

        {!loading && error ? (
          <div className="glass-card movie-detail__panel" style={{ padding: 26 }}>
            <p className="field-error" style={{ margin: 0 }}>
              {error}
            </p>
          </div>
        ) : null}

        {!loading && !error && movie ? (
          <>
            <motion.section
              className="glass-card movie-detail__hero"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            >
              <div className="movie-detail__details-art" aria-hidden>
                <img src="/images/hero-background.png" alt="" />
              </div>
              <motion.div
                className="movie-detail__poster"
                initial={{ opacity: 0, rotate: -2, scale: 0.96 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
              >
                <img
                  src={poster}
                  alt={safeText(movie.title, 'Movie poster')}
                  loading="eager"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={(event) => onPosterImageError(event, preferredPosterUrl(movie))}
                />
              </motion.div>

              <div className="movie-detail__hero-body">
                <div>
                  <div className="movie-detail__eyebrow">Movie details</div>
                  <h1 className="movie-detail__title">{safeText(movie.title, 'Untitled')}</h1>
                  <p className="movie-detail__subtitle">{formatDateLabel(movie.release_date)}</p>

                  <div className="movie-detail__pills">
                    <span className="pill pill--rating">{safeText(movie.rating, '0.0/10')}</span>
                    <span className="pill">{safeText(movie.country, '-')}</span>
                    <span className="pill">{safeText(movie.genres, '-')}</span>
                  </div>
                </div>

                <div className="movie-detail__hero-copy">
                  <p className="movie-detail__summary">{safeText(movie.plot, 'No description available.')}</p>
                  <div className="movie-detail__actors-group">
                    <div className="movie-detail__k">Starring</div>
                    <div className="movie-detail__actors">
                      {actorsList.length > 0
                        ? actorsList.slice(0, 8).map((actor) => (
                            <span key={actor} className="movie-detail__actor-tag">
                              {actor}
                            </span>
                          ))
                        : <span className="movie-detail__actor-tag">Actor information unavailable</span>}
                    </div>
                  </div>
                </div>

                <div className="movie-detail__links movie-detail__links--hero">
                  <a className="btn-ghost" href={movie.imdb_link} target="_blank" rel="noreferrer">
                    IMDb
                  </a>
                  <a className="btn-ghost" href={movie.google_link} target="_blank" rel="noreferrer">
                    Google
                  </a>
                </div>
              </div>
            </motion.section>

            <motion.section
              className="glass-card movie-detail__related"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            >
              <div className="movie-detail__related-head">
                <div>
                  <div className="movie-detail__related-eyebrow">More like this</div>
                  <h2 className="movie-detail__related-title">Recommended for you</h2>
                </div>
              </div>

              <div className="movie-detail__related-grid">
                {relatedLoading
                  ? Array.from({ length: 4 }).map((_, index) => (
                      <div key={index} className="movie-detail__related-skeleton" />
                    ))
                  : relatedMovies.length > 0
                  ? relatedMovies.map((item) => (
                      <button
                        key={`${item.title}-${item.release_date}`}
                        type="button"
                        className="movie-detail__related-card"
                        onClick={() => navigate(`/movie?title=${encodeURIComponent(item.title)}`)}
                      >
                        <div className="movie-detail__related-card-poster">
                          <img
                            src={posterImageUrl(preferredPosterUrl(item))}
                            alt={item.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            decoding="async"
                            onError={(event) => onPosterImageError(event, preferredPosterUrl(item))}
                          />
                          <div className="movie-detail__related-card-badge">
                            {formatSimilarity(item.similarity)} match
                          </div>
                        </div>
                        <div className="movie-detail__related-card-body">
                          <div className="movie-detail__related-card-title">{item.title}</div>
                          <div className="movie-detail__related-card-info">
                            <span>{item.genres?.split(',')[0]?.trim() ?? '—'}</span>
                          </div>
                        </div>
                      </button>
                    ))
                  : (
                      <div className="movie-detail__related-empty">
                        لا توجد توصيات متاحة الآن. جرب فيلمًا آخر أو عدّل البحث.
                      </div>
                    )}
              </div>
            </motion.section>

            <div className="movie-detail__grid">
              <section className="glass-card movie-detail__panel">
                <h2 className="movie-detail__h2">Your rating</h2>
                <p className="movie-detail__muted" style={{ marginTop: 0 }}>
                  {loadingInteractions
                    ? 'Loading ratings…'
                    : `Average: ${
                        interactions?.rating.avg == null ? '—' : interactions.rating.avg.toFixed(1)
                      } / 10 (${interactions?.rating.count ?? 0} ratings)`}
                </p>
                <div className="movie-detail__rating-row" aria-disabled={ratingBusy}>
                  {Array.from({ length: 10 }, (_, idx) => idx + 1).map((n) => {
                    const active = interactions?.rating.mine === n
                    return (
                      <button
                        key={n}
                        type="button"
                        className={`movie-detail__rating-chip ${active ? 'is-active' : ''}`}
                        disabled={ratingBusy}
                        onClick={() => setRating(n)}
                      >
                        {n}
                      </button>
                    )
                  })}
                </div>
                {!user ? (
                  <p className="movie-detail__muted" style={{ marginBottom: 0 }}>
                    <Link className="link-inline" to={loginPathWithNext(`/movie?title=${encodeURIComponent(title)}`, 'search')}>
                      Sign in
                    </Link>{' '}
                    to rate and comment.
                  </p>
                ) : null}
              </section>

              <section className="glass-card movie-detail__panel movie-detail__panel--full">
                <h2 className="movie-detail__h2">Comments</h2>

                <div className="movie-detail__comment-form">
                  <textarea
                    className="movie-detail__textarea"
                    placeholder={user ? 'Write your comment…' : 'Sign in to write a comment…'}
                    value={commentText}
                    disabled={!user || submittingComment}
                    onChange={(e) => setCommentText(e.target.value)}
                    rows={3}
                  />
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={!user || submittingComment || !commentText.trim()}
                    onClick={submitComment}
                  >
                    {submittingComment ? 'Posting…' : 'Post comment'}
                  </button>
                </div>

                <div className="movie-detail__comment-list">
                  {loadingInteractions ? (
                    <p className="movie-detail__muted">Loading comments…</p>
                  ) : null}
                  {!loadingInteractions && (interactions?.comments?.length ?? 0) === 0 ? (
                    <p className="movie-detail__muted">No comments yet. Be the first.</p>
                  ) : null}
                  {(interactions?.comments ?? []).map((c) => (
                    <div key={c.id} className="movie-detail__comment">
                      <div className="movie-detail__comment-head">
                        <span className="movie-detail__comment-user">{safeText(c.user?.username, 'User')}</span>
                        <span className="movie-detail__comment-date">
                          {new Date(c.created_at).toLocaleString()}
                        </span>
                      </div>
                      <div className="movie-detail__comment-text">{safeText(c.text, '')}</div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </>
        ) : null}
      </div>
    </div>
  )
}
