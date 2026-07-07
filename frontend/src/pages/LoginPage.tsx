import { zodResolver } from '@hookform/resolvers/zod'
import { motion } from 'motion/react'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { AuthPageLayout } from '../components/AuthPageLayout'
import { PasswordField } from '../components/PasswordField'
import { useAuth } from '../context/AuthContext'
import { fetchBootstrap, loginRequest } from '../lib/api'
import { safeNextPath } from '../lib/authRedirect'
import { loginSchema, type LoginValues } from '../lib/schemas'

export function LoginPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { refresh, user, ready } = useAuth()
  const next = safeNextPath(searchParams.get('next'))
  const reason = searchParams.get('reason')

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) })

  if (ready && user) {
    return <Navigate to={next} replace />
  }

  const banner =
    reason === 'search'
      ? 'Sign in to search and discover films tailored to you.'
      : reason === 'watch-later'
        ? 'Sign in to save titles to your Watch Later list.'
        : null

  const onSubmit = handleSubmit(async (values) => {
    await fetchBootstrap()
    const { ok, data } = await loginRequest(values.username, values.password)
    if (!ok) {
      const message =
        typeof data === 'object' && data && 'errors' in data
          ? String((data as { errors?: { _global?: string[] } }).errors?._global?.[0] ?? 'Invalid username or password.')
          : 'Invalid username or password.'
      setError('root', { type: 'manual', message })
      return
    }
    await refresh()
    navigate(next, { replace: true })
  })

  return (
    <AuthPageLayout
      title="Welcome back"
      subtitle="Sign in to search, save Watch Later titles, and get personalized picks."
      footer={
        <p>
          New to CineMind?{' '}
          <Link to={`/register?next=${encodeURIComponent(next)}`} className="link-inline">
            Create an account
          </Link>
        </p>
      }
    >
      {banner ? <div className="auth-page__notice">{banner}</div> : null}
      <form onSubmit={onSubmit} className="auth-form" noValidate>
        <div className="auth-field">
          <label htmlFor="username" className="auth-field__label">
            Username
          </label>
          <input
            id="username"
            className="input-field auth-field__input"
            autoComplete="username"
            maxLength={150}
            {...register('username')}
          />
          {errors.username ? <div className="field-error">{errors.username.message}</div> : null}
        </div>

        <PasswordField
          id="password"
          label="Password"
          register={register('password')}
          error={errors.password?.message}
          autoComplete="current-password"
        />

        {errors.root ? <div className="auth-form__alert field-error">{errors.root.message}</div> : null}

        <motion.button
          type="submit"
          className="btn-primary auth-form__submit"
          disabled={isSubmitting}
          whileHover={{ scale: isSubmitting ? 1 : 1.02 }}
          whileTap={{ scale: isSubmitting ? 1 : 0.98 }}
        >
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </motion.button>
      </form>
    </AuthPageLayout>
  )
}
