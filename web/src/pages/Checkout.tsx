import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import QRCode from 'qrcode'
import { formatVnd, formatWhen, invokeFunction } from '../lib/api'
import { supabase } from '../lib/supabase'
import type { CheckoutPayment, Order } from '../lib/types'

function isSepayPayment(payment: CheckoutPayment | null) {
  return Boolean(payment?.checkoutUrl && payment.checkoutFields && payment.provider !== 'vietqr')
}

function isVietQrPayload(value: string | null | undefined) {
  return Boolean(value && value.startsWith('000201') && value.includes('A000000727'))
}

function readStoredPayment(orderId: string) {
  const stored = sessionStorage.getItem(`checkout:${orderId}`)
  if (!stored) return null
  try {
    return JSON.parse(stored) as CheckoutPayment
  } catch {
    return null
  }
}

export function Checkout() {
  const { orderId } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const formRef = useRef<HTMLFormElement>(null)
  const [order, setOrder] = useState<Order | null>(null)
  const [payment, setPayment] = useState<CheckoutPayment | null>(null)
  const [qr, setQr] = useState('')
  const [error, setError] = useState('')
  const paymentResult = searchParams.get('payment')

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

    async function refreshPayment() {
      try {
        const result = await invokeFunction<{ payment: CheckoutPayment; order?: Order }>('checkout-session', {
          orderId,
        })
        if (cancelled) return
        setPayment(result.payment)
        if (result.order) setOrder(result.order)
        if (result.payment.provider === 'paid' || result.order?.status === 'paid') {
          navigate('/access')
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not start checkout')
      }
    }

    load()
    refreshPayment()
    const timer = window.setInterval(() => {
      load()
      refreshPayment()
    }, 4000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [orderId, navigate])

  useEffect(() => {
    if (!orderId) return
    const stored = readStoredPayment(orderId)
    if (stored) setPayment(stored)
  }, [orderId])

  useEffect(() => {
    if (!order || !payment || isSepayPayment(payment) || payment.provider === 'paid' || order.status === 'paid') {
      setQr('')
      return
    }
    if (payment.qrImageUrl) {
      setQr(payment.qrImageUrl)
      return
    }
    if (!isVietQrPayload(payment.qrPayload)) {
      setQr('')
      setError('This order does not have a valid VietQR payment code.')
      return
    }
    QRCode.toDataURL(payment.qrPayload!, { margin: 1, width: 280 }).then(setQr).catch(() => setQr(''))
  }, [order, payment])

  const checkoutURL = payment?.checkoutUrl
  const checkoutFormfields = isSepayPayment(payment) ? payment?.checkoutFields : null

  useEffect(() => {
    if (!orderId || !checkoutFormfields || paymentResult) return
    const key = `checkout:${orderId}:autosubmit`
    if (sessionStorage.getItem(key) !== '1') return
    sessionStorage.removeItem(key)
    formRef.current?.submit()
  }, [orderId, checkoutFormfields, paymentResult])

  if (error) return <p className="error">{error}</p>
  if (!order || !payment) return <p className="muted">Loading checkout…</p>

  if (checkoutFormfields && checkoutURL) {
    return (
      <section className="card narrow">
        <p className="eyebrow">SePay checkout</p>
        <h1>{formatVnd(order.amount_vnd)}</h1>
        <p>
          Continue to SePay to pay by bank transfer. Keep this invoice number if you need support:
        </p>
        <p className="code-chip">{order.transfer_code}</p>
        {paymentResult === 'success' ? (
          <p className="muted">Payment received. Waiting for SePay to confirm the order…</p>
        ) : null}
        {paymentResult === 'error' ? (
          <p className="error">The payment did not complete. You can try again.</p>
        ) : null}
        {paymentResult === 'cancel' ? (
          <p className="muted">Checkout was cancelled. You can pay when you are ready.</p>
        ) : null}
        <p className="muted">Status: {order.status}. Expires {formatWhen(order.expires_at)}.</p>
        <form ref={formRef} action={checkoutURL} method="POST">
          {Object.keys(checkoutFormfields).map((field) => (
            <input key={field} type="hidden" name={field} value={checkoutFormfields[field]} />
          ))}
          <button type="submit">Pay now</button>
        </form>
        <p className="muted">
          After SePay confirms the transfer, this page opens today’s code automatically.
        </p>
        <Link to="/account">Back to account</Link>
      </section>
    )
  }

  return (
    <section className="card narrow">
      <p className="eyebrow">VietQR checkout</p>
      <h1>{formatVnd(order.amount_vnd)}</h1>
      <p>
        Transfer with this exact content so the payment can be matched to your order:
      </p>
      <p className="code-chip">{order.transfer_code}</p>
      {qr ? <img className="qr" src={qr} alt="VietQR payment code" /> : null}
      <p className="muted">Status: {order.status}. Expires {formatWhen(order.expires_at)}.</p>
      <p className="muted">
        After the bank confirms the transfer, this page opens today’s code automatically.
      </p>
      <Link to="/account">Back to account</Link>
    </section>
  )
}
