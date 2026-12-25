import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'

export function RequireAuth() {
  const { session, loading } = useAuth()
  const location = useLocation()
  if (loading) return <p className="muted">Checking session…</p>
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <Outlet />
}

export function RequireSuperAdmin() {
  const { loading, isSuperAdmin, session } = useAuth()
  const location = useLocation()
  if (loading) return <p className="muted">Checking session…</p>
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (!isSuperAdmin) return <Navigate to="/account" replace />
  return <Outlet />
}
