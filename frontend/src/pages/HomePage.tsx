import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { HeroCinematicNav } from '../components/HeroCinematicNav'
import { HeroLottie } from '../components/HeroLottie'
import { useAuth } from '../context/AuthContext'
import { searchMoviesRequest } from '../lib/api'
import { loginPathWithNext } from '../lib/authRedirect'

export function HomePage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const searchRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [searchOpen, setSearchOpen] = useState(false)
  const [displayText, setDisplayText] = useState('')
  const [isDeleting, setIsDeleting] = useState(false)
  const [cursorVisible, setCursorVisible] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const introText = 'Welcome to CineMind'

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

  useEffect(() => {
    if (searchOpen) {
      return
    }

    let timeout = 0

    if (!isDeleting && displayText.length < introText.length) {
      timeout = window.setTimeout(() => setDisplayText(introText.slice(0, displayText.length + 1)), 90)
    } else if (!isDeleting && displayText.length === introText.length) {
      timeout = window.setTimeout(() => setIsDeleting(true), 30000)
    } else if (isDeleting && displayText.length > 0) {
      timeout = window.setTimeout(() => setDisplayText(introText.slice(0, displayText.length - 1)), 60)
    } else if (isDeleting && displayText.length === 0) {
      timeout = window.setTimeout(() => setIsDeleting(false), 500)
    }

    return () => window.clearTimeout(timeout)
  }, [displayText, isDeleting, searchOpen])

  useEffect(() => {
    if (searchOpen) {
      return
    }

    const blink = window.setInterval(() => {
      setCursorVisible((current) => !current)
    }, 500)

    return () => window.clearInterval(blink)
  }, [searchOpen])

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

  function openSearch() {
    setSearchOpen(true)
  }

  useEffect(() => {
    if (!searchOpen) {
      return
    }

    const timeout = window.setTimeout(() => {
      searchRef.current?.focus()
    }, 0)

    return () => window.clearTimeout(timeout)
  }, [searchOpen])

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
        <HeroCinematicNav onSearchClick={openSearch} />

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

          <AnimatePresence>
            {!searchOpen && (
              <motion.div
                className="hero-intro"
                initial={{ opacity: 0, y: 22 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -22 }}
                transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
              >
                <h1 className="hero-intro__heading">
                  
                  <span className="hero-intro__type-text">
                    {displayText}
                    <span className="hero-intro__caret">{cursorVisible ? '|' : ''}</span>
                  </span>
                  <HeroLottie className="hero-intro__lottie" />
                </h1>
                <p className="hero-intro__subtitle">Let's explore your movie taste.</p>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {searchOpen && (
              <motion.div
                className="hero-search-overlay"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              >
                <motion.div
                  className="glass-card cinematic-hero__search-card hero-search-card"
                  initial={{ opacity: 0, scale: 0.88 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.88 }}
                  transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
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
                    Search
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
            </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>
    </div>
  )
}
