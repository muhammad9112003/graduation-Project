import { motion } from 'motion/react'
import { NavLink, useNavigate } from 'react-router-dom'
import { IconWatchLater } from './IconWatchLater'
import { useAuth } from '../context/AuthContext'
import { useWatchLater } from '../context/WatchLaterContext'
import { loginPathWithNext } from '../lib/authRedirect'

type Props = {
  className?: string
}

export function WatchLaterNavLink({ className = 'cinematic-nav__icon-btn' }: Props) {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { count } = useWatchLater()

  if (!user) {
    return (
      <button
        type="button"
        className={`${className} watch-later-nav-link`.trim()}
        title="Sign in for Watch Later"
        aria-label="Sign in for Watch Later"
        onClick={() => navigate(loginPathWithNext('/watch-later', 'watch-later'))}
      >
        <IconWatchLater />
      </button>
    )
  }

  return (
    <NavLink
      to="/watch-later"
      className={({ isActive }) =>
        `${className} watch-later-nav-link${isActive ? ' is-active' : ''}`.trim()
      }
      title="Watch Later"
      aria-label={count > 0 ? `Watch Later, ${count} saved` : 'Watch Later'}
    >
      <IconWatchLater />
      {count > 0 ? (
        <motion.span
          className="watch-later-nav-link__badge"
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          key={count}
        >
          {count > 99 ? '99+' : count}
        </motion.span>
      ) : null}
    </NavLink>
  )
}
