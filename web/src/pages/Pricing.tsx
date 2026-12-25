import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { formatVnd, invokeFunction } from '../lib/api'
import { supabase } from '../lib/supabase'
import type { Plan } from '../lib/types'

export function Pricing() {
  const { session } = useAuth()
  const navigate = useNavigate()
  const [plans, setPlans] = useState<Plan[]>([])
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)

  useEffect(() => {
    supabase
      .from('plans')
      .select('*')
      .eq('active', true)
      .order('price_vnd')
      .then(({ data, error: queryError }) => {
        if (queryError) setError(queryError.message)
        setPlans((data as Plan[]) ?? [])
      })
  }, [])

  async function buy(plan: Plan) {
    if (!session) {
      navigate('/login')
      return
    }
    setBusyId(plan.id)
    setError('')
    try {
      const result = await invokeFunction<{
        order: { id: string }
        payment: { provider?: string }
      }>('create-order', { planId: plan.id })
      sessionStorage.setItem(`checkout:${result.order.id}`, JSON.stringify(result.payment))
      if (result.payment.provider === 'sepay_pg') {
        sessionStorage.setItem(`checkout:${result.order.id}:autosubmit`, '1')
      }
      navigate(`/checkout/${result.order.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start checkout')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section>
      <h1>Passes</h1>
      <p className="lede">Pay with SePay. Access lasts for the window on the pass you buy.</p>
      {error ? <p className="error">{error}</p> : null}
      {plans.length === 0 && !error ? <p className="muted">No passes are on sale right now.</p> : null}
      <div className="plan-grid">
        {plans.map((plan) => (
          <article key={plan.id} className="card">
            <p className="eyebrow">{plan.kind}</p>
            <h2>{plan.name}</h2>
            <p className="price">{formatVnd(plan.price_vnd)}</p>
            <p className="muted">{plan.duration_days} day window</p>
            <button type="button" disabled={busyId === plan.id} onClick={() => buy(plan)}>
              {busyId === plan.id ? 'Starting…' : 'Pay now'}
            </button>
          </article>
        ))}
      </div>
    </section>
  )
}
