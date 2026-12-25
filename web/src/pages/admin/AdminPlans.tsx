import { useEffect, useState, type FormEvent } from 'react'
import { formatVnd } from '../../lib/api'
import { supabase } from '../../lib/supabase'
import type { Plan } from '../../lib/types'

const empty = { kind: 'day' as Plan['kind'], name: '', price_vnd: 50000, duration_days: 1, active: true }

export function AdminPlans() {
  const [plans, setPlans] = useState<Plan[]>([])
  const [form, setForm] = useState(empty)
  const [error, setError] = useState('')

  async function load() {
    const { data, error: queryError } = await supabase.from('plans').select('*').order('id')
    if (queryError) setError(queryError.message)
    setPlans((data as Plan[]) ?? [])
  }

  useEffect(() => {
    load()
  }, [])

  async function createPlan(event: FormEvent) {
    event.preventDefault()
    const { error: insertError } = await supabase.from('plans').insert(form)
    if (insertError) setError(insertError.message)
    else {
      setForm(empty)
      await load()
    }
  }

  async function save(plan: Plan) {
    const { error: updateError } = await supabase
      .from('plans')
      .update({
        name: plan.name,
        price_vnd: plan.price_vnd,
        duration_days: plan.duration_days,
        active: plan.active,
        kind: plan.kind,
      })
      .eq('id', plan.id)
    if (updateError) setError(updateError.message)
    else await load()
  }

  return (
    <div className="stack-lg">
      {error ? <p className="error">{error}</p> : null}
      <form className="card stack" onSubmit={createPlan}>
        <h2>New tier</h2>
        <label>
          Kind
          <select
            value={form.kind}
            onChange={(e) => setForm({ ...form, kind: e.target.value as Plan['kind'] })}
          >
            <option value="day">day</option>
            <option value="month">month</option>
            <option value="year">year</option>
          </select>
        </label>
        <label>
          Name
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        </label>
        <label>
          Price VND
          <input
            type="number"
            value={form.price_vnd}
            onChange={(e) => setForm({ ...form, price_vnd: Number(e.target.value) })}
          />
        </label>
        <label>
          Duration days
          <input
            type="number"
            value={form.duration_days}
            onChange={(e) => setForm({ ...form, duration_days: Number(e.target.value) })}
          />
        </label>
        <button type="submit">Create tier</button>
      </form>
      {plans.map((plan) => (
        <article key={plan.id} className="card stack">
          <p className="muted">
            #{plan.id} · {formatVnd(plan.price_vnd)}
          </p>
          <label>
            Name
            <input
              value={plan.name}
              onChange={(e) =>
                setPlans((rows) => rows.map((row) => (row.id === plan.id ? { ...row, name: e.target.value } : row)))
              }
            />
          </label>
          <label>
            Price VND
            <input
              type="number"
              value={plan.price_vnd}
              onChange={(e) =>
                setPlans((rows) =>
                  rows.map((row) => (row.id === plan.id ? { ...row, price_vnd: Number(e.target.value) } : row)),
                )
              }
            />
          </label>
          <label>
            Duration days
            <input
              type="number"
              value={plan.duration_days}
              onChange={(e) =>
                setPlans((rows) =>
                  rows.map((row) =>
                    row.id === plan.id ? { ...row, duration_days: Number(e.target.value) } : row,
                  ),
                )
              }
            />
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={plan.active}
              onChange={(e) =>
                setPlans((rows) =>
                  rows.map((row) => (row.id === plan.id ? { ...row, active: e.target.checked } : row)),
                )
              }
            />
            Offered
          </label>
          <button type="button" onClick={() => save(plan)}>
            Save
          </button>
        </article>
      ))}
    </div>
  )
}
