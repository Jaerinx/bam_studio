import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatWhen, invokeFunction } from '../lib/api'

type TodayCode = {
  serviceDate: string
  passcode: string
  validFrom: string
  validTo: string
}

export function Access() {
  const [code, setCode] = useState<TodayCode | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    invokeFunction<TodayCode>('get-today-code')
      .then(setCode)
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load the code'))
  }, [])

  if (error) {
    return (
      <section className="card narrow">
        <h1>Today’s code</h1>
        <p className="error">{error}</p>
        <Link className="button" to="/pricing">
          Buy a pass
        </Link>
      </section>
    )
  }

  if (!code) return <p className="muted">Loading today’s code…</p>

  return (
    <section className="card narrow">
      <p className="eyebrow">{code.serviceDate}</p>
      <h1>Today’s door code</h1>
      <p className="door-code">{code.passcode}</p>
      <p className="muted">
        Valid {formatWhen(code.validFrom)} – {formatWhen(code.validTo)}
      </p>
      <button type="button" onClick={() => navigator.clipboard.writeText(code.passcode)}>
        Copy code
      </button>
    </section>
  )
}
