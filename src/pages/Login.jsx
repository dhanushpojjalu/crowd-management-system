import { useState } from 'react'
import { Eye, EyeOff, LoaderCircle } from 'lucide-react'
import { Navigate } from 'react-router-dom'
import { APP_NAME, Brand } from '../components/common/Brand.jsx'
import { useAuth } from '../hooks/useAuth.js'
import { ApiError } from '../utils/errorUtils.js'

export function Login() {
  const { session, signIn, isSigningIn } = useAuth()
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')

  if (session) return <Navigate to="/overview" replace />

  async function handleSubmit(event) {
    event.preventDefault()
    if (isSigningIn) return

    const form = event.currentTarget
    const values = new FormData(form)
    const email = values.get('email').trim()
    const password = values.get('password')
    const fieldErrors = {}

    if (!email) fieldErrors.email = 'Enter your email address.'
    else if (form.elements.email.validity.typeMismatch) fieldErrors.email = 'Enter a valid email address.'
    if (!password) fieldErrors.password = 'Enter your password.'
    setErrors(fieldErrors)
    setFormError('')

    const firstInvalid = Object.keys(fieldErrors)[0]
    if (firstInvalid) {
      form.elements[firstInvalid].focus()
      return
    }

    try {
      await signIn({ email, password })
    } catch (error) {
      if (error?.kind !== 'canceled') {
        setFormError(error instanceof ApiError ? error.message : 'Sign-in failed. Please try again.')
      }
    }
  }

  function clearError(event) {
    const { name } = event.target
    if (errors[name]) setErrors((current) => ({ ...current, [name]: undefined }))
    if (formError) setFormError('')
  }

  return (
    <main className="login-scene" aria-labelledby="welcome-heading">
      <div className="login-composition">
        <h1 id="welcome-heading" className="max-w-xl text-center text-[clamp(2rem,3.1vw,3.5rem)] leading-[1.13] font-bold tracking-tight text-white min-[900px]:text-left">
          Welcome to the<br className="hidden sm:block" /> {APP_NAME}
        </h1>

        <section className="w-full max-w-[25rem] overflow-hidden rounded-xl bg-white shadow-2xl" aria-label="Sign in">
          <header className="teal-pattern flex min-h-27 items-center justify-center px-6 py-5">
            <Brand />
          </header>
          <form className="grid gap-4 p-6 sm:p-7" noValidate onSubmit={handleSubmit} aria-busy={isSigningIn}>
            <div>
              <label htmlFor="email" className="field-label">Email</label>
              <input id="email" name="email" type="email" autoComplete="username" required disabled={isSigningIn}
                className="form-field" aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'email-error' : undefined}
                onChange={clearError} />
              {errors.email && <p id="email-error" className="field-error" role="alert">{errors.email}</p>}
            </div>
            <div>
              <label htmlFor="password" className="field-label">Password</label>
              <div className="relative">
                <input id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password"
                  required disabled={isSigningIn} className="form-field pr-12" aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? 'password-error' : undefined} onChange={clearError} />
                <button type="button" className="password-toggle" onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}>
                  {showPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
                </button>
              </div>
              {errors.password && <p id="password-error" className="field-error" role="alert">{errors.password}</p>}
            </div>
            {formError && <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{formError}</p>}
            <button type="submit" className="primary-button" disabled={isSigningIn}>
              {isSigningIn && <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />}
              {isSigningIn ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        </section>
      </div>
    </main>
  )
}
