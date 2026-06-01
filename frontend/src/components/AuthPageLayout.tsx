import { motion } from 'motion/react'
import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'

type Props = {
  title: string
  subtitle: string
  children: ReactNode
  footer: ReactNode
  badge?: string
}

export function AuthPageLayout({ title, subtitle, children, footer, badge = 'Members only' }: Props) {
  return (
    <div className="auth-page">
      <motion.div
        className="auth-page__bg"
        style={{ backgroundImage: 'url(/images/hero-cinematic-collage.png)' }}
        initial={{ scale: 1.06, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
      />
      <div className="auth-page__vignette" aria-hidden />

      <div className="auth-page__shell">
        <motion.header
          className="auth-page__top"
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <Link to="/" className="auth-page__brand">
            <span className="auth-page__brand-mark">CG</span>
            <span>CineMind</span>
          </Link>
          <span className="auth-page__badge">{badge}</span>
        </motion.header>

        <div className="auth-page__grid">
          <motion.aside
            className="auth-page__pitch"
            initial={{ opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.65, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
          >
            <p className="auth-page__eyebrow">Cinema intelligence</p>
            <h2 className="auth-page__pitch-title hero-title">Your seat is waiting</h2>
            <p className="auth-page__pitch-copy">
              Sign in to unlock personalized picks, live search, and your private Watch Later shelf — secured with
              industry-grade password rules.
            </p>
            <ul className="auth-page__perks">
              <li>AI-powered movie discovery</li>
              <li>Save titles for Watch Later</li>
              <li>Session protected with CSRF tokens</li>
            </ul>
          </motion.aside>

          <motion.div
            className="auth-page__card glass-card"
            initial={{ opacity: 0, y: 22, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.65, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
          >
            <h1 className="auth-page__title">{title}</h1>
            <p className="auth-page__subtitle">{subtitle}</p>
            {children}
            <div className="auth-page__footer">{footer}</div>
          </motion.div>
        </div>
      </div>
    </div>
  )
}
