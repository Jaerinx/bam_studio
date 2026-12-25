import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'

export function PostAuthRedirect() {
  const { session, loading } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    if (loading || !session) return
    const next = sessionStorage.getItem('postAuthRedirect')
    if (!next) return
    sessionStorage.removeItem('postAuthRedirect')
    navigate(next, { replace: true })
  }, [loading, session, navigate])

  return null
}
