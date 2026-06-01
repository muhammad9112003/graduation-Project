import { motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { HeroCinematicNav } from '../components/HeroCinematicNav'
import { useAuth } from '../context/AuthContext'
import { searchMoviesRequest } from '../lib/api'
import { loginPathWithNext } from '../lib/authRedirect'

export function HomePage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const searchRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!user || !query.trim()) {
      setSuggestions([])
      return
    }
    const handle = window.setTimeout(async () => {
      const items = await searchMoviesRequest(query)
      setSuggestions(items)
    }, 220)
    return () => window.clearTimeout(handle)
  }, [query, user])

  const heroBackground = useMemo(() => '/images/hero-cinematic-collage.png', [])

  function runSearch(nextQuery?: string) {
    const value = (nextQuery ?? query).trim()
    if (!value) {
      setError('Type a movie, actor, genre, year, or mood to begin.')
      return
    }
    if (!user) {
      setError(null)
      navigate(loginPathWithNext(`/results?q=${encodeURIComponent(value)}`, 'search'))
      return
    }
    setError(null)
    navigate(`/results?q=${encodeURIComponent(value)}`)
  }

  return (
    <div>
      <section className="hero-stage cinematic-hero" style={{ height: '100vh' }}>
        <motion.div
          className="hero-bg hero-bg--cinematic"
          style={{
            backgroundImage: `url(${heroBackground})`,
          }}
          initial={{ scale: 1.04, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 1.05, ease: [0.16, 1, 0.3, 1] }}
        />
        <div className="hero-letterbox" aria-hidden />
        <HeroCinematicNav onSearchClick={() => searchRef.current?.focus()} />

        <div
          className="cinematic-hero__content"
          style={{
            position: 'relative',
            zIndex: 2,
            flex: 1,
            width: '100%',
            padding:
              'clamp(96px, 14vh, 132px) clamp(20px, 4vw, 40px) clamp(48px, 7vw, 88px)',
            maxWidth: 1120,
            margin: '0 auto',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            gap: 22,
            
          }}
        >

          <motion.div
            className="glass-card cinematic-hero__search-card hero-search-card"
            initial={{ opacity: 0, y: 22, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.65, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className="hero-search">
              <label htmlFor="hero-search" className="hero-search__label">
                What are you in the mood for?
              </label>
              <div className="hero-search__row">
                <div className="hero-search__field">
                  <span className="hero-search__field-icon" aria-hidden>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="11" cy="11" r="7" />
                      <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
                    </svg>
                  </span>
                  <motion.input
                    ref={searchRef}
                    id="hero-search"
                    className="hero-search__input"
                    dir="auto"
                    lang="ar"
                    placeholder="دراما مصرية ٢٠١٩ · أفلام عادل امام · اكشن"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        runSearch()
                      }
                    }}
                    list="movie-suggestions"
                    whileFocus={{ scale: 1.005 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                  />
                </div>
                <motion.button
                  type="button"
                  className="hero-search__submit btn-primary"
                  onClick={() => runSearch()}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  Discover
                </motion.button>
              </div>
              {!user ? (
                <div className="hero-search__guest">
                  <span className="hero-search__guest-lock" aria-hidden>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="5" y="11" width="14" height="10" rx="2" />
                      <path d="M8 11V8a4 4 0 118 0v3" strokeLinecap="round" />
                    </svg>
                  </span>
                  <p>
                    <Link to={loginPathWithNext('/', 'search')} className="link-inline">
                      Sign in
                    </Link>{' '}
                    or{' '}
                    <Link to="/register" className="link-inline">
                      create an account
                    </Link>{' '}
                    to search and save Watch Later titles.
                  </p>
                </div>
              ) : (
                <p className="hero-search__hint">Search in Arabic or English — genres, actors, years, or a title.</p>
              )}
              <datalist id="movie-suggestions">
                {suggestions.map((title) => (
                  <option key={title} value={title} />
                ))}
              </datalist>
              {error ? <div className="field-error">{error}</div> : null}
            </div>
          </motion.div>
        </div>
      </section>
    </div>
  )
}
