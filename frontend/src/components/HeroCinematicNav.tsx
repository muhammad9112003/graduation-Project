import { motion } from 'motion/react'
import { NavLink } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { WatchLaterNavLink } from './WatchLaterNavLink'

type Props = {
  onSearchClick: () => void
}

function BrandMark() {
  return <img src="/logo.png" alt="CineMind logo" className="cinematic-nav__logo" />
}

function IconSearch() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
    </svg>
  )
}

export function HeroCinematicNav({ onSearchClick }: Props) {
  const { user, ready, logout } = useAuth()

  return (
    <motion.header
      className="cinematic-nav"
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
    >
      <NavLink to="/" className="cinematic-nav__brand">
        <BrandMark />
        <span className="cinematic-nav__title">CineMind</span>
      </NavLink>

      <nav className="cinematic-nav__links" aria-label="Primary">
        <NavLink
          to="/"
          className={({ isActive }) => `cinematic-nav__link${isActive ? ' is-active' : ''}`}
          end
        >
          Home
        </NavLink>
        <NavLink
          to="/movies"
          className={({ isActive }) => `cinematic-nav__link${isActive ? ' is-active' : ''}`}
        >
          Movies &amp; Shows
        </NavLink>
        <NavLink
          to="/watch-later"
          className={({ isActive }) => `cinematic-nav__link${isActive ? ' is-active' : ''}`}
        >
          Watch Later
        </NavLink>
      </nav>

      <div className="cinematic-nav__actions">
        {ready && user ? (
          <>
            <span className="cinematic-nav__user">{user.username}</span>
            <button type="button" className="cinematic-nav__icon-btn" onClick={() => void logout()} title="Log out">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </>
        ) : (
          <>
            <NavLink to="/login" className="cinematic-nav__text-link">
              Log in
            </NavLink>
            <NavLink to="/register" className="cinematic-nav__text-link cinematic-nav__text-link--emph">
              Register
            </NavLink>
          </>
        )}
        <button type="button" className="cinematic-nav__icon-btn" onClick={onSearchClick} title="Search">
          <IconSearch />
        </button>
        <WatchLaterNavLink />
      </div>
    </motion.header>
  )
}
