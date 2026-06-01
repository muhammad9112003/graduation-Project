import { motion } from 'motion/react'
import { NavLink } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { WatchLaterNavLink } from './WatchLaterNavLink'

type Props = {
  onSearchClick: () => void
}

function BrandMark() {
  return (
    <svg width="44" height="44" viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
      <defs>
        <linearGradient id="cg-orbit" x1="6" y1="8" x2="38" y2="36" gradientUnits="userSpaceOnUse">
          <stop stopColor="#7af8ff" />
          <stop offset="0.55" stopColor="#8fb2ff" />
          <stop offset="1" stopColor="#b9a6ff" />
        </linearGradient>
      </defs>
      <circle cx="22" cy="22" r="20" fill="rgba(6,12,26,0.85)" stroke="url(#cg-orbit)" strokeWidth="1.5" />
      <circle cx="22" cy="22" r="12" stroke="url(#cg-orbit)" strokeWidth="1.2" strokeDasharray="4 3" opacity="0.9" />
      <circle cx="22" cy="22" r="6" fill="none" stroke="url(#cg-orbit)" strokeWidth="1" opacity="0.75" />
      <path
        d="M22 10v6M22 28v6M10 22h6M28 22h6"
        stroke="url(#cg-orbit)"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.85"
      />
      <path
        d="M16 18c2-1 4-1 6 0 2 1 4 1 6 0M17 24c1.5 1 3.5 1.5 5.5 1.2M21.5 27c1 .8 2.2 1 3.5.6"
        stroke="#c9e8ff"
        strokeWidth="1"
        strokeLinecap="round"
        fill="none"
        opacity="0.9"
      />
    </svg>
  )
}

function IconSearch() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
    </svg>
  )
}

function IconBell() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M12 22a2 2 0 002-2H10a2 2 0 002 2z" />
      <path d="M18 16V11a6 6 0 10-12 0v5l-2 2h16l-2-2z" strokeLinejoin="round" />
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
        <span className="cinematic-nav__link is-muted">Movies &amp; Shows</span>
        <span className="cinematic-nav__link is-muted">Support</span>
        <span className="cinematic-nav__link is-muted">Subscriptions</span>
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
        <button type="button" className="cinematic-nav__icon-btn" title="Notifications">
          <IconBell />
        </button>
      </div>
    </motion.header>
  )
}
