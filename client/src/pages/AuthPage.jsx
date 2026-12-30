import { useState } from 'react'
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, UserRound } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { errorMessage } from '../services/api'
import Brand from '../components/layout/Brand'
import Button from '../components/common/Button'
import './AuthPage.css'

export default function AuthPage({ register = false }) {
  const { authenticate } = useAuth()
  const { state } = useLocation()
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const action = register ? 'Create account' : 'Log in'

  async function submit(event) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    if (new TextEncoder().encode(fields.password).length > 72) {
      setError('Your password must fit within 72 bytes. Some characters use more than one byte.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await authenticate(register ? 'register' : 'login', fields)
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <main className="auth-page" id="main" tabIndex={-1}>
      <title>{action + ' — Resumr'}</title>
      <Brand />
      <section className="auth-card card">
        <h1>{register ? 'Create your account' : 'Welcome back'}</h1>
        <p>{register ? 'Save your career profile and build resumes from it.' : 'Log in to open your profile and saved resumes.'}</p>
        <form onSubmit={submit} className="fields">
          {register && (
            <label>Full name
              <span className="auth-input"><UserRound />
                <input name="name" autoComplete="name" required maxLength={100} pattern=".*\S.*" placeholder="Alex Morgan" />
              </span>
            </label>
          )}
          <label>Email address
            <span className="auth-input"><Mail />
              <input name="email" type="email" required autoComplete="email" maxLength={254} placeholder="you@example.com" />
            </span>
          </label>
          <div>
            <label htmlFor="password">Password</label>
            <div className="auth-input">
              <LockKeyhole />
              <input id="password" name="password" type={visible ? 'text' : 'password'} required
                minLength={register ? 12 : 1} autoComplete={register ? 'new-password' : 'current-password'}
                aria-describedby={register ? 'password-hint' : undefined} placeholder="Enter your password" />
              <button className="icon-button" type="button" aria-label={visible ? 'Hide password' : 'Show password'}
                onClick={() => setVisible(!visible)}>{visible ? <EyeOff /> : <Eye />}</button>
            </div>
            {register && <small id="password-hint">Use at least 12 characters, up to 72 bytes.</small>}
          </div>
          {error && <p role="alert">{error}</p>}
          <Button type="submit" disabled={busy}>{busy ? 'Please wait…' : action}<ArrowRight size={18} /></Button>
        </form>
        <p>{register ? 'Already have an account?' : 'New to Resumr?'}{' '}
          <Link state={state} replace to={register ? '/login' : '/register'}>{register ? 'Log in' : 'Create account'}</Link>
        </p>
      </section>
    </main>
  )
}
