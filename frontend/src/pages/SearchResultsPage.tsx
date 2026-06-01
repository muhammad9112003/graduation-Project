import { motion, type Variants } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { WatchLaterButton } from '../components/WatchLaterButton'
import { WatchLaterNavLink } from '../components/WatchLaterNavLink'
import { onPosterImageError, posterImageUrl, recommendRequest } from '../lib/api'
import { formatSimilarity, type MovieResult } from '../lib/movie'

const PAGE_SIZE = 20

const gridContainer: Variants = {
  hidden: {},
  show: {
    transition: {
      staggerChildren: 0.045,
      delayChildren: 0.04,
    },
  },
}

const cardItem: Variants = {
  hidden: { opacity: 0, y: 28, scale: 0.96 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] },
  },
  exit: { opacity: 0, scale: 0.98, transition: { duration: 0.2 } },
}

function Poster({ movie }: { movie: MovieResult }) {
  return (
    <motion.div
      className="movie-card__poster-wrap movie-card__poster-wrap--actions"
      whileHover={{ scale: 1.03 }}
      transition={{ type: 'spring', stiffness: 380, damping: 24 }}
    >
      <WatchLaterButton movie={movie} variant="card" />
      <img
        className="movie-card__poster"
        src={posterImageUrl(movie.poster_url)}
        alt={movie.title}
        loading="lazy"
        referrerPolicy="no-referrer"
        decoding="async"
        onError={(event) => onPosterImageError(event, movie.poster_url)}
      />
    </motion.div>
  )
}

export function SearchResultsPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const query = (searchParams.get('q') ?? '').trim()

  const [allResults, setAllResults] = useState<MovieResult[]>([])
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const animateFromIndex = useRef(0)

  useEffect(() => {
    if (!query) {
      setLoading(false)
      setError('No search query provided.')
      setAllResults([])
      return
    }

    let cancelled = false
    setLoading(true)
    setError(null)
    setVisibleCount(PAGE_SIZE)
    animateFromIndex.current = 0

    void (async () => {
      const { ok, data } = await recommendRequest(query, 80)
      if (cancelled) return
      setLoading(false)
      if (!ok) {
        const message =
          typeof data === 'object' && data && 'error' in data
            ? String((data as { error?: string }).error)
            : 'Unable to load recommendations.'
        setError(message)
        setAllResults([])
        return
      }
      const payload = data as { recommendations?: MovieResult[] }
      setAllResults(payload.recommendations ?? [])
    })()

    return () => {
      cancelled = true
    }
  }, [query])

  const visible = allResults.slice(0, visibleCount)
  const hasMore = visibleCount < allResults.length

  function handleShowMore() {
    setLoadingMore(true)
    animateFromIndex.current = visibleCount
    window.setTimeout(() => {
      setVisibleCount((count) => Math.min(count + PAGE_SIZE, allResults.length))
      setLoadingMore(false)
    }, 120)
  }

  return (
    <div className="results-page">
      <motion.div
        className="results-page__glow results-page__glow--cyan"
        aria-hidden
        animate={{ opacity: [0.35, 0.55, 0.35], scale: [1, 1.06, 1] }}
        transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        className="results-page__glow results-page__glow--violet"
        aria-hidden
        animate={{ opacity: [0.25, 0.45, 0.25], scale: [1.04, 1, 1.04] }}
        transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
      />

      <motion.header
        className="results-page__header"
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
      >
        <motion.button
          type="button"
          className="results-page__back"
          onClick={() => navigate('/')}
          whileHover={{ x: -3 }}
          whileTap={{ scale: 0.97 }}
        >
          <span aria-hidden>←</span> Back
        </motion.button>
        <div className="results-page__header-actions">
          <WatchLaterNavLink className="results-page__icon-btn" />
          <Link to="/" className="results-page__brand">
            <span className="results-page__brand-mark">CG</span>
            <span>CineMind</span>
          </Link>
        </div>
      </motion.header>

      <div className="results-page__inner">
        <motion.div
          className="results-page__intro"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
        >
          <h1 className="results-page__title hero-title">Your picks</h1>
          <p className="results-page__subtitle">Hand-picked films tuned to your taste — scroll and explore.</p>
        </motion.div>

        {loading ? (
          <motion.div
            className="results-page__skeleton-grid"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            {Array.from({ length: 8 }).map((_, index) => (
              <motion.div
                key={index}
                className="results-skeleton-card"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05, duration: 0.4 }}
              />
            ))}
          </motion.div>
        ) : null}

        {!loading && error ? (
          <motion.div
            className="results-page__message glass-card"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
          >
            <p className="field-error" style={{ margin: 0 }}>
              {error}
            </p>
            <motion.button
              type="button"
              className="btn-primary"
              style={{ marginTop: 16 }}
              onClick={() => navigate('/')}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              Search again
            </motion.button>
          </motion.div>
        ) : null}

        {!loading && !error && allResults.length === 0 ? (
          <motion.div
            className="results-page__message glass-card"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
          >
            <p style={{ margin: 0, color: 'var(--muted)' }}>No titles matched this search. Try another phrase.</p>
            <motion.button
              type="button"
              className="btn-primary"
              style={{ marginTop: 16 }}
              onClick={() => navigate('/')}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              Back to search
            </motion.button>
          </motion.div>
        ) : null}

        {!loading && !error && visible.length > 0 ? (
          <>
            <motion.div
              className="grid-cards results-page__grid"
              variants={gridContainer}
              initial="hidden"
              animate="show"
            >
              {visible.map((movie, index) => {
                const isNewBatch = index >= animateFromIndex.current
                const detailsHref = `/movie?title=${encodeURIComponent(movie.title)}`
                return (
                  <motion.article
                    key={`${movie.title}-${movie.release_date}`}
                    className="movie-card results-movie-card"
                    variants={cardItem}
                    layout
                    initial={isNewBatch ? 'hidden' : false}
                    animate="show"
                    transition={{
                      delay: isNewBatch ? (index - animateFromIndex.current) * 0.045 : 0,
                    }}
                    role="button"
                    tabIndex={0}
                    onClick={() => navigate(detailsHref)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        navigate(detailsHref)
                      }
                    }}
                  >
                    <Poster movie={movie} />
                    <div className="body">
                      <div className="results-movie-card__title">{movie.title}</div>
                      <div className="results-movie-card__meta">{movie.release_date}</div>
                      <div className="results-movie-card__pills">
                        <span className="pill pill--rating">{movie.rating}</span>
                        <span className="pill pill--match">Match {formatSimilarity(movie.similarity)}</span>
                      </div>
                      <div className="results-movie-card__genres">{movie.genres}</div>
                      <div className="results-movie-card__actions">
                        <a
                          className="btn-ghost"
                          href={movie.google_link}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                        >
                          Google
                        </a>
                        <a
                          className="btn-ghost"
                          href={movie.imdb_link}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                        >
                          IMDb
                        </a>
                      </div>
                    </div>
                  </motion.article>
                )
              })}
            </motion.div>

            {hasMore ? (
              <motion.div
                className="results-page__more-wrap"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2, duration: 0.45 }}
              >
                <motion.button
                  type="button"
                  className="results-page__more-btn"
                  disabled={loadingMore}
                  onClick={handleShowMore}
                  whileHover={{ scale: loadingMore ? 1 : 1.03, y: loadingMore ? 0 : -2 }}
                  whileTap={{ scale: loadingMore ? 1 : 0.97 }}
                  animate={
                    loadingMore
                      ? { opacity: 0.7 }
                      : { boxShadow: ['0 18px 50px rgba(122,248,255,0.2)', '0 22px 60px rgba(185,166,255,0.28)', '0 18px 50px rgba(122,248,255,0.2)'] }
                  }
                  transition={
                    loadingMore
                      ? { duration: 0.2 }
                      : { boxShadow: { duration: 2.8, repeat: Infinity, ease: 'easeInOut' } }
                  }
                >
                  {loadingMore ? 'Loading…' : 'Show more'}
                </motion.button>
              </motion.div>
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  )
}
