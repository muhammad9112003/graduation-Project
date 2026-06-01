import { motion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import {
  createMovieCommentRequest,
  movieDetailRequest,
  movieInteractionsRequest,
  onPosterImageError,
  posterImageUrl,
  setMovieRatingRequest,
  type MovieDetail,
  type MovieInteractions,
} from '../lib/api'
import { loginPathWithNext } from '../lib/authRedirect'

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

  const [commentText, setCommentText] = useState('')
  const [submittingComment, setSubmittingComment] = useState(false)
  const [ratingBusy, setRatingBusy] = useState(false)

  const poster = useMemo(() => posterImageUrl(movie?.poster_url), [movie?.poster_url])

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
              <div className="movie-detail__poster">
                <img
                  src={poster}
                  alt={safeText(movie.title, 'Movie poster')}
                  loading="eager"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={(event) => onPosterImageError(event, movie.poster_url)}
                />
              </div>

              <div className="movie-detail__hero-body">
                <h1 className="movie-detail__title">{safeText(movie.title, 'Untitled')}</h1>
                <p className="movie-detail__subtitle">{formatDateLabel(movie.release_date)}</p>

                <div className="movie-detail__pills">
                  <span className="pill pill--rating">{safeText(movie.rating, '0.0/10')}</span>
                  <span className="pill">{safeText(movie.country, '-')}</span>
                  <span className="pill">{safeText(movie.genres, '-')}</span>
                </div>

                <div className="movie-detail__links">
                  <a className="btn-ghost" href={movie.google_link} target="_blank" rel="noreferrer">
                    Google
                  </a>
                  <a className="btn-ghost" href={movie.imdb_link} target="_blank" rel="noreferrer">
                    IMDb
                  </a>
                </div>
              </div>
            </motion.section>

            <div className="movie-detail__grid">
              <section className="glass-card movie-detail__panel">
                <h2 className="movie-detail__h2">Overview</h2>
                <p className="movie-detail__text">{safeText(movie.plot, 'No overview available yet.')}</p>
                <div className="movie-detail__kv">
                  <div>
                    <div className="movie-detail__k">Actors</div>
                    <div className="movie-detail__v">{safeText(movie.actors, '-')}</div>
                  </div>
                  <div>
                    <div className="movie-detail__k">Genres</div>
                    <div className="movie-detail__v">{safeText(movie.genres, '-')}</div>
                  </div>
                  <div>
                    <div className="movie-detail__k">Country</div>
                    <div className="movie-detail__v">{safeText(movie.country, '-')}</div>
                  </div>
                </div>
              </section>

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

