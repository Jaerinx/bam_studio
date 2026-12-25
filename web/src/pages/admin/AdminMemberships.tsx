import { useEffect, useState, type FormEvent } from 'react'
import { formatWhen } from '../../lib/api'
import { supabase } from '../../lib/supabase'
import type { Membership, Plan, Profile } from '../../lib/types'

export function AdminMemberships() {
  const [rows, setRows] = useState<Membership[]>([])
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [plans, setPlans] = useState<Plan[]>([])
  const [userId, setUserId] = useState('')
  const [planId, setPlanId] = useState('')
  const [endsAt, setEndsAt] = useState('')
  const [error, setError] = useState('')

  async function load() {
    const [memberships, people, planRows] = await Promise.all([
      supabase.from('memberships').select('*').order('ends_at', { ascending: false }),
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('plans').select('*').order('id'),
    ])
    setRows((memberships.data as Membership[]) ?? [])
    setProfiles((people.data as Profile[]) ?? [])
    setPlans((planRows.data as Plan[]) ?? [])
  }

  useEffect(() => {
    load()
  }, [])

  async function grant(event: FormEvent) {
    event.preventDefault()
    const plan = plans.find((item) => String(item.id) === planId)
    const start = new Date()
    const end = endsAt ? new Date(endsAt) : new Date(start.getTime() + (plan?.duration_days ?? 1) * 86400000)
    const { error: insertError } = await supabase.from('memberships').insert({
      user_id: userId,
      plan_id: plan?.id ?? null,
      starts_at: start.toISOString(),
      ends_at: end.toISOString(),
      status: 'active',
      source: 'admin',
    })
    if (insertError) setError(insertError.message)
    else await load()
  }

  async function setStatus(id: number, status: Membership['status']) {
    const { error: updateError } = await supabase.from('memberships').update({ status }).eq('id', id)
    if (updateError) setError(updateError.message)
    else await load()
  }

  return (
    <div className="stack-lg">
      {error ? <p className="error">{error}</p> : null}
      <form className="card stack" onSubmit={grant}>
        <h2>Grant a pass</h2>
        <label>
          Member
          <select value={userId} onChange={(e) => setUserId(e.target.value)} required>
            <option value="">Select member</option>
            {profiles.map((profile) => (
              <option key={profile.id} value={profile.id}>
                {profile.email}
              </option>
            ))}
          </select>
        </label>
        <label>
          Plan
          <select value={planId} onChange={(e) => setPlanId(e.target.value)}>
            <option value="">Custom window</option>
            {plans.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Ends at
          <input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
        </label>
        <button type="submit">Grant</button>
      </form>
      <div className="card">
        <ul className="list">
          {rows.map((row) => (
            <li key={row.id}>
              <span>
                {profiles.find((profile) => profile.id === row.user_id)?.email ?? row.user_id} · {row.status} ·{' '}
                {formatWhen(row.ends_at)}
              </span>
              <span className="row-actions">
                <button type="button" className="ghost" onClick={() => setStatus(row.id, 'paused')}>
                  Pause
                </button>
                <button type="button" className="ghost" onClick={() => setStatus(row.id, 'revoked')}>
                  Revoke
                </button>
                <button type="button" className="ghost" onClick={() => setStatus(row.id, 'active')}>
                  Activate
                </button>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
