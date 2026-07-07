import { zodResolver } from '@hookform/resolvers/zod'
import { motion } from 'motion/react'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { AuthPageLayout } from '../components/AuthPageLayout'
import { PasswordField } from '../components/PasswordField'
import { useAuth } from '../context/AuthContext'
import { fetchBootstrap, registerRequest } from '../lib/api'
import { safeNextPath } from '../lib/authRedirect'
import { registerSchema, type RegisterValues } from '../lib/schemas'

export function RegisterPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { refresh, user, ready } = useAuth()
  const next = safeNextPath(searchParams.get('next'))

  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { username: '', email: '', password: '', password_confirm: '' },
  })

  const passwordValue = watch('password')

  if (ready && user) {
    return <Navigate to={next} replace />
  }

  const onSubmit = handleSubmit(async (values) => {
    await fetchBootstrap()
    const { ok, data } = await registerRequest({
      username: values.username,
      email: values.email,
      password: values.password,
      password_confirm: values.password_confirm,
    })
    if (!ok) {
      const serverErrors =
        typeof data === 'object' && data && 'errors' in data
          ? (data as { errors: Record<string, string[]> }).errors
          : null
      if (serverErrors) {
        Object.entries(serverErrors).forEach(([field, messages]) => {
          const message = messages?.[0]
          if (!message) return
          if (field === 'username') setError('username', { message })
          else if (field === 'email') setError('email', { message })
          else if (field === 'password') setError('password', { message })
          else if (field === 'password_confirm') setError('password_confirm', { message })
          else setError('root', { type: 'manual', message })
        })
      } else {
        setError('root', { type: 'manual', message: 'Registration failed. Please try again.' })
      }
      return
    }
    await refresh()
    navigate(next, { replace: true })
  })

  return (
    <AuthPageLayout
      title="Create your account"
      subtitle="Join CineMind with a strong password — your watchlist and searches stay tied to your profile."
      badge="Secure signup"
      footer={
        <p>
          Already have an account?{' '}
          <Link to={`/login?next=${encodeURIComponent(next)}`} className="link-inline">
            Sign in
          </Link>
        </p>
      }
    >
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
          <p className="auth-field__hint">Letters, numbers, and underscores only.</p>
          {errors.username ? <div className="field-error">{errors.username.message}</div> : null}
        </div>

        <div className="auth-field">
          <label htmlFor="email" className="auth-field__label">
            Email <span className="auth-field__optional">(optional)</span>
          </label>
          <input
            id="email"
            type="email"
            className="input-field auth-field__input"
            autoComplete="email"
            maxLength={254}
            {...register('email')}
          />
          {errors.email ? <div className="field-error">{errors.email.message}</div> : null}
        </div>

        <PasswordField
          id="password"
          label="Password"
          register={register('password')}
          error={errors.password?.message}
          autoComplete="new-password"
          showStrength
          value={passwordValue}
        />

        <PasswordField
          id="password_confirm"
          label="Confirm password"
          register={register('password_confirm')}
          error={errors.password_confirm?.message}
          autoComplete="new-password"
        />

        <ul className="auth-form__rules">
          <li>At least 8 characters</li>
          <li>Uppercase, lowercase, number, and symbol</li>
          <li>Validated on device and server</li>
        </ul>

        {errors.root ? <div className="auth-form__alert field-error">{errors.root.message}</div> : null}

        <motion.button
          type="submit"
          className="btn-primary auth-form__submit"
          disabled={isSubmitting}
          whileHover={{ scale: isSubmitting ? 1 : 1.02 }}
          whileTap={{ scale: isSubmitting ? 1 : 0.98 }}
        >
          {isSubmitting ? 'Creating account…' : 'Create account'}
        </motion.button>
      </form>
    </AuthPageLayout>
  )
}
