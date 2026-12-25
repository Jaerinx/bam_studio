export type Role = 'member' | 'super_admin'

export type Profile = {
  id: string
  email: string | null
  role: Role
  created_at: string
}

export type Plan = {
  id: number
  kind: 'day' | 'month' | 'year'
  name: string
  price_vnd: number
  duration_days: number
  active: boolean
}

export type CheckoutPayment = {
  provider?: 'sepay_pg' | 'vietqr' | 'paid'
  checkoutUrl?: string
  checkoutFields?: Record<string, string>
  formFields?: string[]
  qrImageUrl?: string | null
  qrPayload?: string | null
  transferCode?: string
}

export type Order = {
  id: string
  user_id: string
  plan_id: number
  amount_vnd: number
  transfer_code: string
  status: 'pending' | 'paid' | 'expired' | 'cancelled'
  created_at: string
  paid_at: string | null
  expires_at: string
}

export type Membership = {
  id: number
  user_id: string
  plan_id: number | null
  starts_at: string
  ends_at: string
  status: 'active' | 'paused' | 'revoked'
  source: 'payment' | 'admin'
}

export type LockCode = {
  id: number
  ttlock_pwd_id: number | null
  passcode: string
  name: string | null
  kind: 'daily' | 'custom' | 'random'
  valid_from: string | null
  valid_to: string | null
  status: 'active' | 'deleted'
  is_today_code: boolean
  created_at: string
}

export type DailyCode = {
  id: number
  service_date: string
  passcode: string
  valid_from: string
  valid_to: string
  status: string
}
