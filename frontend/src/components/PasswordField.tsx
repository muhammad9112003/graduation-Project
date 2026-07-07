import { useState } from 'react'
import type { UseFormRegisterReturn } from 'react-hook-form'

type Props = {
  id: string
  label: string
  register: UseFormRegisterReturn
  error?: string
  autoComplete?: string
  showStrength?: boolean
  value?: string
}

function strengthScore(password: string) {
  let score = 0
  if (password.length >= 8) score += 1
  if (password.length >= 12) score += 1
  if (/[A-Z]/.test(password)) score += 1
  if (/[a-z]/.test(password)) score += 1
  if (/[0-9]/.test(password)) score += 1
  if (/[^A-Za-z0-9]/.test(password)) score += 1
  return score
}

export function PasswordField({
  id,
  label,
  register,
  error,
  autoComplete = 'current-password',
  showStrength = false,
  value = '',
}: Props) {
  const [visible, setVisible] = useState(false)
  const score = showStrength ? strengthScore(value) : 0
  const labels = ['Too weak', 'Fair', 'Good', 'Strong', 'Excellent']
  const strengthLabel = labels[Math.min(Math.max(score - 1, 0), labels.length - 1)]

  return (
    <div className="auth-field">
      <label htmlFor={id} className="auth-field__label">
        {label}
      </label>
      <div className="auth-field__password-wrap">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          className="input-field auth-field__input"
          autoComplete={autoComplete}
          maxLength={128}
          {...register}
        />
        <button
          type="button"
          className="auth-field__toggle"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
        >
          {visible ? 'Hide' : 'Show'}
        </button>
      </div>
      {showStrength && value ? (
        <div className="auth-field__strength" aria-live="polite">
          <div className="auth-field__strength-bar">
            <span className="auth-field__strength-fill" data-level={Math.min(score, 5)} />
          </div>
          <span className="auth-field__strength-text">{strengthLabel}</span>
        </div>
      ) : null}
      {error ? <div className="field-error">{error}</div> : null}
    </div>
  )
}
