import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'

export function Home() {
  const { session } = useAuth()
  return (
    <section className="hero-panel">
      <p className="eyebrow">Door access</p>
      <h1>A new studio code every day.</h1>
      <p className="lede">
        Sign in with Google, pay with VietQR, and view today’s TTLock code while your day, month, or
        year pass is active.
      </p>
      <div className="actions">
        <Link className="button" to={session ? '/access' : '/pricing'}>
          {session ? 'View today’s code' : 'See passes'}
        </Link>
        <Link className="button ghost" to="/pricing">
          Pricing
        </Link>
      </div>
    </section>
  )
}
