import { motion, type Variants } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { WatchLaterButton } from '../components/WatchLaterButton'
import { WatchLaterNavLink } from '../components/WatchLaterNavLink'
import { useAuth } from '../context/AuthContext'
import {
  onPosterImageError,
  posterImageUrl,
  preferredPosterUrl,
  tasteProfileRequest,
  trendingMoviesRequest,
  type TasteAnswer,
  type TasteProfile,
} from '../lib/api'
import { formatSimilarity, type MovieResult } from '../lib/movie'

const SEARCH_HISTORY_PREFIX = 'cinemind-search-history'

type QuizOption = {
  label: string
  value: string
}

type QuizQuestion = {
  id: string
  text: string
  options: QuizOption[]
}

type SearchHistoryEntry = {
  query: string
  movies: MovieResult[]
  updatedAt: number
}

const QUIZ: QuizQuestion[] = [
  {
    id: 'mood',
    text: 'لما تفتح فيلم، بتحب الإحساس يكون إيه؟',
    options: [
      { label: 'هادئ وعاطفي', value: 'mood:slow' },
      { label: 'أدرينالين وحركة', value: 'mood:adrenaline' },
      { label: 'ضحك وخفة', value: 'mood:laugh' },
      { label: 'غموض وتوتر', value: 'mood:mystery' },
    ],
  },
  {
    id: 'pace',
    text: 'إيقاع الفيلم المفضل عندك؟',
    options: [
      { label: 'سريع', value: 'pace:fast' },
      { label: 'متوازن', value: 'pace:balanced' },
      { label: 'بطيء ومركز', value: 'pace:slow' },
    ],
  },
  {
    id: 'genre-first',
    text: 'اختار نوع أقرب لقلبك',
    options: [
      { label: 'دراما', value: 'genre:دراما' },
      { label: 'أكشن', value: 'genre:اكشن' },
      { label: 'كوميدي', value: 'genre:كوميدي' },
      { label: 'رومانسي', value: 'genre:رومانسي' },
    ],
  },
  {
    id: 'conflict',
    text: 'القصة تشدك أكتر لما تكون عن؟',
    options: [
      { label: 'حب وعلاقات', value: 'conflict:love' },
      { label: 'جريمة وتحقيق', value: 'conflict:crime' },
      { label: 'عيلة ومجتمع', value: 'conflict:family' },
      { label: 'نجاة ومطاردة', value: 'conflict:survival' },
    ],
  },
  {
    id: 'ending',
    text: 'نهاية الفيلم تحبها؟',
    options: [
      { label: 'مريحة', value: 'ending:hopeful' },
      { label: 'حزينة بس حلوة', value: 'ending:bittersweet' },
      { label: 'فيها تويست', value: 'ending:twist' },
      { label: 'مفتوحة للتفكير', value: 'ending:open' },
    ],
  },
  {
    id: 'country',
    text: 'تميل لأي طابع؟',
    options: [
      { label: 'مصري / عربي', value: 'country:مصر' },
      { label: 'أمريكي', value: 'country:United States' },
      { label: 'أوروبي', value: 'country:France' },
      { label: 'مش فارقة', value: 'country:any' },
    ],
  },
  {
    id: 'era',
    text: 'الفترة اللي بتحبها؟',
    options: [
      { label: 'أفلام جديدة', value: 'era:recent' },
      { label: 'كلاسيكيات', value: 'era:classic' },
      { label: '2005-2018', value: 'era:modern' },
    ],
  },
  {
    id: 'darkness',
    text: 'درجة الدارك اللي تناسبك؟',
    options: [
      { label: 'خفيف', value: 'dark:light' },
      { label: 'متوسط', value: 'dark:medium' },
      { label: 'تقيل ومظلم', value: 'dark:heavy' },
    ],
  },
  {
    id: 'visual',
    text: 'الشكل البصري الأقرب ليك؟',
    options: [
      { label: 'واقعي', value: 'style:real' },
      { label: 'خيالي', value: 'style:fantasy' },
      { label: 'خشن وجريء', value: 'style:gritty' },
    ],
  },
  {
    id: 'night',
    text: 'بتتفرج غالبًا مع مين؟',
    options: [
      { label: 'لوحدي', value: 'mood:mystery' },
      { label: 'صحابي', value: 'night:friends' },
      { label: 'العيلة', value: 'night:family' },
      { label: 'دِيت نايت', value: 'night:date' },
    ],
  },
  {
    id: 'rating',
    text: 'تهتم بالتقييم قد إيه؟',
    options: [
      { label: 'لازم عالي', value: 'rating:8' },
      { label: 'كويس كفاية', value: 'rating:7' },
      { label: 'الفكرة أهم', value: 'rating:0' },
    ],
  },
  {
    id: 'scare',
    text: 'الرعب بالنسبة لك؟',
    options: [
      { label: 'مش ليا', value: 'dark:light' },
      { label: 'نفسي وغامض', value: 'scare:psych' },
      { label: 'رعب صريح', value: 'scare:horror' },
    ],
  },
  {
    id: 'scale',
    text: 'تحب القصة حجمها؟',
    options: [
      { label: 'شخصية وقريبة', value: 'scale:intimate' },
      { label: 'كبيرة وملحمية', value: 'scale:epic' },
      { label: 'في النص', value: 'pace:balanced' },
    ],
  },
  {
    id: 'rewatch',
    text: 'الفيلم اللي تعيده يكون؟',
    options: [
      { label: 'مريح', value: 'rewatch:comfort' },
      { label: 'يفتح الدماغ', value: 'rewatch:mind' },
      { label: 'يهز المشاعر', value: 'rewatch:emotion' },
    ],
  },
  {
    id: 'genre-second',
    text: 'لو تختار نوع تاني؟',
    options: [
      { label: 'جريمة', value: 'genre:جريمة' },
      { label: 'إثارة', value: 'genre:اثارة' },
      { label: 'غموض', value: 'genre:غموض' },
      { label: 'خيال', value: 'genre:خيال' },
    ],
  },
  {
    id: 'hero',
    text: 'البطل اللي بتحبه؟',
    options: [
      { label: 'شخص عادي بيتغير', value: 'style:real' },
      { label: 'محقق ذكي', value: 'conflict:crime' },
      { label: 'بطل حركة', value: 'pace:fast' },
      { label: 'شخصية معقدة', value: 'dark:medium' },
    ],
  },
  {
    id: 'humor',
    text: 'الكوميديا عندك؟',
    options: [
      { label: 'أساسية', value: 'genre:كوميدي' },
      { label: 'خفيفة وسط القصة', value: 'humor:dry' },
      { label: 'اجتماعية', value: 'humor:social' },
      { label: 'مش مهمة', value: 'genre:دراما' },
    ],
  },
  {
    id: 'sound',
    text: 'الموسيقى والأجواء؟',
    options: [
      { label: 'رومانسية', value: 'genre:رومانسي' },
      { label: 'توتر', value: 'genre:اثارة' },
      { label: 'دراما هادية', value: 'genre:دراما' },
    ],
  },
  {
    id: 'risk',
    text: 'تجرب أفلام مختلفة؟',
    options: [
      { label: 'آه جدًا', value: 'style:fantasy' },
      { label: 'لو التقييم عالي', value: 'rating:8' },
      { label: 'أفضل المضمون', value: 'rewatch:comfort' },
    ],
  },
  {
    id: 'final-pick',
    text: 'آخر اختيار سريع',
    options: [
      { label: 'دراما نفسية', value: 'genre:دراما' },
      { label: 'مطاردة وتشويق', value: 'genre:اثارة' },
      { label: 'قصة حب', value: 'genre:رومانسي' },
      { label: 'ضحك اجتماعي', value: 'genre:كوميدي' },
    ],
  },
]

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 18, scale: 0.98 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.42, ease: [0.16, 1, 0.3, 1] } },
}

function MovieTile({ movie }: { movie: MovieResult }) {
  const navigate = useNavigate()
  const posterUrl = preferredPosterUrl(movie)

  return (
    <motion.article
      className="movie-card movies-hub-card"
      variants={cardVariants}
      role="button"
      tabIndex={0}
      onClick={() => navigate(`/movie?title=${encodeURIComponent(movie.title)}`)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          navigate(`/movie?title=${encodeURIComponent(movie.title)}`)
        }
      }}
    >
      <div className="movie-card__poster-wrap movie-card__poster-wrap--actions">
        <WatchLaterButton movie={movie} variant="card" />
        <img
          className="movie-card__poster"
          src={posterImageUrl(posterUrl)}
          alt={movie.title}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={(event) => onPosterImageError(event, posterUrl)}
        />
      </div>
      <div className="body">
        <div className="results-movie-card__title">{movie.title}</div>
        <div className="results-movie-card__meta">{movie.release_date}</div>
        <div className="results-movie-card__pills">
          <span className="pill pill--rating">{movie.rating}</span>
          <span className="pill pill--match">{formatSimilarity(movie.similarity)}</span>
        </div>
        <div className="results-movie-card__genres">{movie.genres}</div>
      </div>
    </motion.article>
  )
}

export function MoviesShowsPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [profile, setProfile] = useState<TasteProfile | null>(null)
  const [profileMovies, setProfileMovies] = useState<MovieResult[]>([])
  const [profileLoading, setProfileLoading] = useState(false)
  const [profileError, setProfileError] = useState<string | null>(null)

  const [searchHistory, setSearchHistory] = useState<SearchHistoryEntry[]>([])
  const [selectedHistoryIndex, setSelectedHistoryIndex] = useState(0)

  const [trendingKind, setTrendingKind] = useState<'top' | 'new'>('top')
  const [trendingMovies, setTrendingMovies] = useState<MovieResult[]>([])
  const [trendingLoading, setTrendingLoading] = useState(false)

  const answerList: TasteAnswer[] = useMemo(
    () => Object.entries(answers).map(([questionId, value]) => ({ questionId, value })),
    [answers],
  )
  const answeredCount = answerList.length
  const quizDone = answeredCount === QUIZ.length

  function setAnswer(questionId: string, value: string) {
    setAnswers((current) => ({ ...current, [questionId]: value }))
    setProfileError(null)
  }

  async function runTasteQuiz() {
    if (!quizDone || profileLoading) return
    setProfileLoading(true)
    setProfileError(null)
    const { ok, data } = await tasteProfileRequest(answerList, 20)
    setProfileLoading(false)
    if (!ok) {
      setProfileError('مش قادرين نطلع ذوقك دلوقتي. جرّب تاني.')
      return
    }
    const payload = data as { profile?: TasteProfile; recommendations?: MovieResult[] }
    setProfile(payload.profile ?? null)
    setProfileMovies(payload.recommendations ?? [])
  }

  useEffect(() => {
    let cancelled = false
    setTrendingLoading(true)
    void (async () => {
      const { ok, data } = await trendingMoviesRequest(trendingKind, 20)
      if (cancelled) return
      setTrendingLoading(false)
      if (!ok) {
        setTrendingMovies([])
        return
      }
      const payload = data as { movies?: MovieResult[] }
      setTrendingMovies(payload.movies ?? [])
    })()
    return () => {
      cancelled = true
    }
  }, [trendingKind])

  useEffect(() => {
    if (!user?.username) return
    try {
      const raw = localStorage.getItem(`${SEARCH_HISTORY_PREFIX}:${user.username}`)
      const parsed = raw ? (JSON.parse(raw) as SearchHistoryEntry[]) : []
      const valid = Array.isArray(parsed)
        ? parsed.filter((item) => item.query && Array.isArray(item.movies) && item.movies.length > 0)
        : []
      setSearchHistory(valid)
      setSelectedHistoryIndex(0)
    } catch {
      setSearchHistory([])
    }
  }, [user?.username])

  const selectedHistory = searchHistory[selectedHistoryIndex]

  return (
    <div className="movies-hub">
      <motion.header
        className="results-page__header movies-hub__header"
        initial={{ opacity: 0, y: -14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      >
        <button type="button" className="results-page__back" onClick={() => navigate('/')}>
          <span aria-hidden>←</span> Home
        </button>
        <div className="results-page__header-actions">
          <WatchLaterNavLink className="results-page__icon-btn" />
          <Link to="/" className="results-page__brand">
            CineMind
          </Link>
        </div>
      </motion.header>

      <main className="movies-hub__inner">
        <section className="movies-hub__hero">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          >
            <p className="movies-hub__eyebrow">Movies & Shows</p>
            <h1 className="movies-hub__title">اعرف ذوقك، دور، وشوف الترند.</h1>
          </motion.div>
        </section>

        <section className="movies-hub__section movies-hub__quiz">
          <div className="movies-hub__section-head">
            <div>
              <p className="movies-hub__eyebrow">Taste Quiz</p>
              <h2>20 سؤال يحددوا ذوقك</h2>
            </div>
            <span className="movies-hub__progress">{answeredCount}/{QUIZ.length}</span>
          </div>

          <div className="movies-hub__questions">
            {QUIZ.map((question, index) => (
              <div key={question.id} className="movies-hub__question">
                <div className="movies-hub__question-title">
                  <span>{String(index + 1).padStart(2, '0')}</span>
                  {question.text}
                </div>
                <div className="movies-hub__options">
                  {question.options.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className={answers[question.id] === option.value ? 'is-selected' : ''}
                      onClick={() => setAnswer(question.id, option.value)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="movies-hub__quiz-footer">
            <button type="button" className="btn-primary" disabled={!quizDone || profileLoading} onClick={runTasteQuiz}>
              {profileLoading ? 'Analyzing…' : 'Show my taste'}
            </button>
            {profileError ? <p className="field-error">{profileError}</p> : null}
          </div>

          {profile ? (
            <motion.div className="movies-hub__profile" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
              <div>
                <p className="movies-hub__eyebrow">Your profile</p>
                <h3>{profile.name}</h3>
                <p>Seed movie: {profile.seed_movie}</p>
              </div>
              <div className="movies-hub__traits">
                {profile.traits.map((trait) => (
                  <span key={trait} className="pill">
                    {trait}
                  </span>
                ))}
              </div>
            </motion.div>
          ) : null}

          {profileMovies.length > 0 ? (
            <motion.div className="movies-hub__rail" initial="hidden" animate="show">
              {profileMovies.map((movie) => (
                <MovieTile key={`profile-${movie.title}-${movie.release_date}`} movie={movie} />
              ))}
            </motion.div>
          ) : null}
        </section>

        <section className="movies-hub__section">
          <div className="movies-hub__section-head">
            <div>
              <p className="movies-hub__eyebrow">From your searches</p>
              <h2>أفلام من الحاجات اللي دورت عليها</h2>
            </div>
          </div>
          {searchHistory.length > 0 ? (
            <>
              <div className="movies-hub__history-tabs">
                {searchHistory.map((entry, index) => (
                  <button
                    key={`${entry.query}-${entry.updatedAt}`}
                    type="button"
                    className={selectedHistoryIndex === index ? 'is-active' : ''}
                    onClick={() => setSelectedHistoryIndex(index)}
                  >
                    {entry.query}
                  </button>
                ))}
              </div>
              {selectedHistory ? (
                <p className="movies-hub__history-note">
                  بناءً على بحثك عن <strong>{selectedHistory.query}</strong>، دي أفلام قريبة من ذوقك.
                </p>
              ) : null}
              <motion.div className="movies-hub__rail" initial="hidden" animate="show">
                {(selectedHistory?.movies ?? []).map((movie) => (
                  <MovieTile key={`history-${selectedHistory?.query}-${movie.title}-${movie.release_date}`} movie={movie} />
                ))}
              </motion.div>
            </>
          ) : (
            <div className="movies-hub__empty-history">
              <p>لسه مفيش بحث محفوظ. ابحث عن فيلم من الصفحة الرئيسية، وهنعرض هنا الأفلام اللي شبه بحثك كجزء من ذوقك.</p>
              <button type="button" className="btn-primary" onClick={() => navigate('/')}>
                Go search
              </button>
            </div>
          )}
        </section>

        <section className="movies-hub__section">
          <div className="movies-hub__section-head">
            <div>
              <p className="movies-hub__eyebrow">Trending</p>
              <h2>الأعلى تقييمًا والجديد</h2>
            </div>
            <div className="movies-hub__tabs">
              <button type="button" className={trendingKind === 'top' ? 'is-active' : ''} onClick={() => setTrendingKind('top')}>
                Top rated
              </button>
              <button type="button" className={trendingKind === 'new' ? 'is-active' : ''} onClick={() => setTrendingKind('new')}>
                New
              </button>
            </div>
          </div>
          {trendingLoading ? (
            <div className="movies-hub__loading">Loading…</div>
          ) : (
            <motion.div className="movies-hub__rail" initial="hidden" animate="show">
              {trendingMovies.map((movie) => (
                <MovieTile key={`trending-${movie.title}-${movie.release_date}`} movie={movie} />
              ))}
            </motion.div>
          )}
        </section>
      </main>
    </div>
  )
}
