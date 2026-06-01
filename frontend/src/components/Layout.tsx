import { motion } from 'motion/react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `nav-pill ${isActive ? 'active' : ''}`.trim()

export function Layout() {
  const { user, ready, logout } = useAuth()
  const { pathname } = useLocation()
  const showGlobalHeader =
    pathname !== '/' &&
    pathname !== '/results' &&
    pathname !== '/watch-later' &&
    pathname !== '/login' &&
    pathname !== '/register'

  return (
    <div className="page-shell">
      {showGlobalHeader ? (
      <motion.header
        initial={{ y: -16, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 20,
          padding: '16px clamp(16px, 3vw, 28px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          backdropFilter: 'blur(18px) saturate(140%)',
          WebkitBackdropFilter: 'blur(18px) saturate(140%)',
          background: 'linear-gradient(180deg, rgba(255,255,255,0.12), rgba(255,255,255,0.04))',
          borderBottom: '1px solid rgba(255, 255, 255, 0.12)',
        }}
      >
        <NavLink to="/" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <motion.div
            whileHover={{ rotate: -4, scale: 1.04 }}
            transition={{ type: 'spring', stiffness: 320, damping: 18 }}
            style={{
              width: 44,
              height: 44,
              borderRadius: 16,
              background: 'linear-gradient(135deg, var(--cyan), #8fb2ff 55%, var(--violet))',
              display: 'grid',
              placeItems: 'center',
              fontWeight: 900,
              color: '#06121f',
              boxShadow: '0 16px 40px rgba(122, 248, 255, 0.28)',
            }}
          >
            CG
          </motion.div>
          <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.1 }}>
            <span style={{ fontWeight: 800, letterSpacing: '0.02em' }}>CineMind</span>
            <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600 }}>Cinema intelligence</span>
          </div>
        </NavLink>

        <nav className="glass-panel" style={{ display: 'flex', gap: 6, padding: '6px 8px' }}>
          <NavLink to="/" className={linkClass} end>
            Home
          </NavLink>
          <span className="nav-pill muted">Movies &amp; Shows</span>
          <span className="nav-pill muted">Support</span>
          <span className="nav-pill muted">Subscriptions</span>
        </nav>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {ready && user ? (
            <>
              <span style={{ color: 'var(--muted)', fontSize: 14, fontWeight: 600 }}>{user.username}</span>
              <motion.button
                type="button"
                className="btn-ghost"
                onClick={() => void logout()}
                whileTap={{ scale: 0.97 }}
              >
                Log out
              </motion.button>
            </>
          ) : (
            <>
              <NavLink to="/login" className="btn-ghost" style={{ borderRadius: 999 }}>
                Log in
              </NavLink>
              <NavLink to="/register" className="btn-primary" style={{ display: 'inline-block' }}>
                Register
              </NavLink>
            </>
          )}
        </div>
      </motion.header>
      ) : null}

      <style>{`
        .nav-pill {
          padding: 8px 14px;
          border-radius: 999px;
          font-size: 14px;
          color: var(--text);
          font-weight: 600;
          transition: background 0.2s ease, color 0.2s ease, transform 0.2s ease;
        }
        .nav-pill.active {
          background: rgba(255, 255, 255, 0.14);
          color: var(--cyan);
          box-shadow: 0 10px 30px rgba(122, 248, 255, 0.12);
        }
        .nav-pill.muted {
          color: var(--muted);
          cursor: default;
        }
      `}</style>

      <main style={{ flex: 1 }}>
        <Outlet />
      </main>
    </div>
  )
}
