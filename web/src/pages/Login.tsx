import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'

export function Login() {
  const { signInWithGoogle } = useAuth()
  const location = useLocation()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const from = (location.state as { from?: string } | null)?.from ?? '/access'

  async function onGoogle() {
    setError('')
    setBusy(true)
    try {
      await signInWithGoogle(from)
    } catch (err) {
      setBusy(false)
      setError(err instanceof Error ? err.message : 'Could not start Google sign-in')
    }
  }

  return (
    <section className="card narrow">
      <p className="eyebrow">BAM Studio</p>
      <h1>Continue with Google</h1>
      <p className="muted">
        Sign up or sign in with your Google account. A studio profile is created the first time you
        continue.
      </p>
      {error ? <p className="error">{error}</p> : null}
      <button type="button" className="google" onClick={onGoogle} disabled={busy}>
        {busy ? 'Redirecting to Google…' : 'Continue with Google'}
      </button>
    </section>
  )
}
