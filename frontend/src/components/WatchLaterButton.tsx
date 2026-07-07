import type { MouseEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { IconWatchLater } from './IconWatchLater'
import { useAuth } from '../context/AuthContext'
import { useWatchLater } from '../context/WatchLaterContext'
import { loginPathWithNext } from '../lib/authRedirect'
import type { MovieResult } from '../lib/movie'

type Props = {
  movie: MovieResult
  variant?: 'card' | 'nav'
  className?: string
}

export function WatchLaterButton({ movie, variant = 'card', className = '' }: Props) {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { isSaved, toggle } = useWatchLater()
  const saved = user ? isSaved(movie) : false

  function handleClick(event: MouseEvent) {
    event.preventDefault()
    event.stopPropagation()
    if (!user) {
      navigate(loginPathWithNext('/watch-later', 'watch-later'))
      return
    }
    toggle(movie)
  }

  return (
    <button
      type="button"
      className={`watch-later-btn watch-later-btn--${variant} ${saved ? 'is-saved' : ''} ${className}`.trim()}
      title={user ? (saved ? 'Remove from Watch Later' : 'Save to Watch Later') : 'Sign in to use Watch Later'}
      aria-label={user ? (saved ? 'Remove from Watch Later' : 'Save to Watch Later') : 'Sign in to use Watch Later'}
      aria-pressed={saved}
      onClick={handleClick}
    >
      <IconWatchLater size={variant === 'nav' ? 20 : 18} filled={saved} />
    </button>
  )
}
