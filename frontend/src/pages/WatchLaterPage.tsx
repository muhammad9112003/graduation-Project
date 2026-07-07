import { motion, type Variants } from 'motion/react'
import { Link, useNavigate } from 'react-router-dom'
import { IconWatchLater } from '../components/IconWatchLater'
import { WatchLaterButton } from '../components/WatchLaterButton'
import { useWatchLater } from '../context/WatchLaterContext'
import { onPosterImageError, preferredPosterUrl, posterImageUrl } from '../lib/api'
import { formatSimilarity } from '../lib/movie'
import { movieKey } from '../lib/watchLater'

const gridContainer: Variants = {
  hidden: {},
  show: {
    transition: { staggerChildren: 0.05, delayChildren: 0.05 },
  },
}

const cardItem: Variants = {
  hidden: { opacity: 0, y: 24, scale: 0.97 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.48, ease: [0.16, 1, 0.3, 1] },
  },
}

export function WatchLaterPage() {
  const navigate = useNavigate()
  const { items } = useWatchLater()

  return (
    <div className="results-page watch-later-page">
      <motion.div
        className="results-page__glow results-page__glow--cyan"
        aria-hidden
        animate={{ opacity: [0.3, 0.5, 0.3] }}
        transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        className="results-page__glow results-page__glow--violet"
        aria-hidden
        animate={{ opacity: [0.2, 0.4, 0.2] }}
        transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut' }}
      />

      <motion.header
        className="results-page__header"
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      >
        <motion.button
          type="button"
          className="results-page__back"
          onClick={() => navigate(-1)}
          whileHover={{ x: -3 }}
          whileTap={{ scale: 0.97 }}
        >
          <span aria-hidden>←</span> Back
        </motion.button>
        <Link to="/" className="results-page__brand">
          <span>CineMind</span>
        </Link>
      </motion.header>

      <div className="results-page__inner">
        <motion.div
          className="results-page__intro watch-later-page__intro"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="watch-later-page__title-row">
            <span className="watch-later-page__title-icon" aria-hidden>
              <IconWatchLater size={28} />
            </span>
            <h1 className="results-page__title hero-title">Watch Later</h1>
          </div>
          <p className="results-page__subtitle">
            Titles you saved to enjoy when you are ready — tap the icon on any film to add or remove.
          </p>
        </motion.div>

        {items.length === 0 ? (
          <motion.div
            className="results-page__message glass-card watch-later-page__empty"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
          >
            <IconWatchLater size={40} />
            <p style={{ margin: '12px 0 0', color: 'var(--muted)' }}>Nothing saved yet. Explore picks and save films for later.</p>
            <motion.button
              type="button"
              className="btn-primary"
              style={{ marginTop: 18 }}
              onClick={() => navigate('/')}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              Start searching
            </motion.button>
          </motion.div>
        ) : (
          <motion.div className="grid-cards results-page__grid" variants={gridContainer} initial="hidden" animate="show">
            {items.map((movie) => {
              const posterUrl = preferredPosterUrl(movie)

              return (
              <motion.article
                key={movieKey(movie)}
                className="movie-card results-movie-card"
                variants={cardItem}
                layout
              >
                <div className="movie-card__poster-wrap">
                  <img
                    className="movie-card__poster"
                    src={posterImageUrl(posterUrl)}
                    alt={movie.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    decoding="async"
                    onError={(event) => onPosterImageError(event, posterUrl)}
                  />
                  <WatchLaterButton movie={movie} variant="card" />
                </div>
                <div className="body">
                  <div className="results-movie-card__title">{movie.title}</div>
                  <div className="results-movie-card__meta">{movie.release_date}</div>
                  <div className="results-movie-card__pills">
                    <span className="pill pill--rating">{movie.rating}</span>
                    <span className="pill pill--match">Match {formatSimilarity(movie.similarity)}</span>
                  </div>
                  <div className="results-movie-card__genres">{movie.genres}</div>
                  <div className="results-movie-card__actions">
                    <a className="btn-ghost" href={movie.imdb_link} target="_blank" rel="noreferrer">
                      IMDb
                    </a>
                    <a className="btn-ghost" href={movie.google_link} target="_blank" rel="noreferrer">
                      Google
                    </a>
                  </div>
                </div>
              </motion.article>
              )
            })}
          </motion.div>
        )}
      </div>
    </div>
  )
}
