import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import QRCode from 'qrcode'
import { formatVnd, formatWhen } from '../lib/api'
import { supabase } from '../lib/supabase'
import type { Order } from '../lib/types'

export function Checkout() {
  const { orderId } = useParams()
  const navigate = useNavigate()
  const [order, setOrder] = useState<Order | null>(null)
  const [qr, setQr] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!orderId) return
    let cancelled = false

    async function load() {
      const { data, error: queryError } = await supabase
        .from('orders')
        .select('*')
        .eq('id', orderId)
        .maybeSingle()
      if (cancelled) return
      if (queryError) {
        setError(queryError.message)
        return
      }
      const next = data as Order | null
      setOrder(next)
      if (next?.status === 'paid') navigate('/access')
    }

    load()
    const timer = window.setInterval(load, 4000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [orderId, navigate])

  useEffect(() => {
    if (!order) return
    const stored = sessionStorage.getItem(`checkout:${order.id}`)
    const payment = stored ? (JSON.parse(stored) as { qrImageUrl?: string | null; qrPayload?: string | null }) : null
    if (payment?.qrImageUrl) {
      setQr(payment.qrImageUrl)
      return
    }
    const payload = payment?.qrPayload || order.transfer_code
    QRCode.toDataURL(payload, { margin: 1, width: 280 }).then(setQr).catch(() => setQr(''))
  }, [order])

  if (error) return <p className="error">{error}</p>
  if (!order) return <p className="muted">Loading checkout…</p>

  return (
    <section className="card narrow">
      <p className="eyebrow">VietQR checkout</p>
      <h1>{formatVnd(order.amount_vnd)}</h1>
      <p>
        Transfer with this exact content so the payment can be matched to your order:
      </p>
      <p className="code-chip">{order.transfer_code}</p>
      {qr ? <img className="qr" src={qr} alt="Transfer code QR" /> : null}
      <p className="muted">Status: {order.status}. Expires {formatWhen(order.expires_at)}.</p>
      <p className="muted">
        After the bank confirms the transfer, this page opens today’s code automatically.
      </p>
      <Link to="/account">Back to account</Link>
    </section>
  )
}
