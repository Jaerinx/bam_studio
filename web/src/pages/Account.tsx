import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { formatVnd, formatWhen } from '../lib/api'
import { supabase } from '../lib/supabase'
import type { Membership, Order } from '../lib/types'

export function Account() {
  const { session, profile } = useAuth()
  const [orders, setOrders] = useState<Order[]>([])
  const [memberships, setMemberships] = useState<Membership[]>([])

  useEffect(() => {
    if (!session) return
    supabase
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false })
      .then(({ data }) => setOrders((data as Order[]) ?? []))
    supabase
      .from('memberships')
      .select('*')
      .order('ends_at', { ascending: false })
      .then(({ data }) => setMemberships((data as Membership[]) ?? []))
  }, [session])

  return (
    <section className="stack-lg">
      <div>
        <h1>Account</h1>
        <p className="muted">
          {profile?.email} · {profile?.role}
        </p>
      </div>
      <div className="card">
        <h2>Memberships</h2>
        {memberships.length === 0 ? <p className="muted">No passes yet.</p> : null}
        <ul className="list">
          {memberships.map((row) => (
            <li key={row.id}>
              {row.status} · {formatWhen(row.starts_at)} → {formatWhen(row.ends_at)}
            </li>
          ))}
        </ul>
      </div>
      <div className="card">
        <h2>Orders</h2>
        <ul className="list">
          {orders.map((order) => (
            <li key={order.id}>
              <Link to={`/checkout/${order.id}`}>
                {order.transfer_code} · {formatVnd(order.amount_vnd)} · {order.status}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
