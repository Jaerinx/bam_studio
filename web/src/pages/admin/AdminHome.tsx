import { useEffect, useState } from 'react'
import { invokeFunction } from '../../lib/api'
import { supabase } from '../../lib/supabase'

export function AdminHome() {
  const [counts, setCounts] = useState({ members: 0, memberships: 0, orders: 0 })
  const [rotateMessage, setRotateMessage] = useState('')

  useEffect(() => {
    Promise.all([
      supabase.from('profiles').select('id', { count: 'exact', head: true }),
      supabase.from('memberships').select('id', { count: 'exact', head: true }),
      supabase.from('orders').select('id', { count: 'exact', head: true }),
    ]).then(([profiles, memberships, orders]) => {
      setCounts({
        members: profiles.count ?? 0,
        memberships: memberships.count ?? 0,
        orders: orders.count ?? 0,
      })
    })
  }, [])

  async function rotate() {
    setRotateMessage('')
    try {
      await invokeFunction('rotate-daily-code', { force: true })
      setRotateMessage('Today’s code was rotated.')
    } catch (err) {
      setRotateMessage(err instanceof Error ? err.message : 'Rotation failed')
    }
  }

  return (
    <div className="stack">
      <div className="plan-grid">
        <article className="card">
          <p className="eyebrow">Members</p>
          <p className="price">{counts.members}</p>
        </article>
        <article className="card">
          <p className="eyebrow">Memberships</p>
          <p className="price">{counts.memberships}</p>
        </article>
        <article className="card">
          <p className="eyebrow">Orders</p>
          <p className="price">{counts.orders}</p>
        </article>
      </div>
      <button type="button" onClick={rotate}>
        Rotate today’s code
      </button>
      {rotateMessage ? <p className="muted">{rotateMessage}</p> : null}
    </div>
  )
}
