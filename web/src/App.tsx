import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthProvider'
import { Layout } from './components/Layout'
import { RequireAuth, RequireSuperAdmin } from './components/Guards'
import { isSupabaseConfigured } from './lib/supabase'
import { Access } from './pages/Access'
import { Account } from './pages/Account'
import { Checkout } from './pages/Checkout'
import { PostAuthRedirect } from './components/PostAuthRedirect'
import { Home } from './pages/Home'
import { Login } from './pages/Login'
import { Pricing } from './pages/Pricing'
import { Setup } from './pages/Setup'
import { AdminCodes } from './pages/admin/AdminCodes'
import { AdminHome } from './pages/admin/AdminHome'
import { AdminLayout } from './pages/admin/AdminLayout'
import { AdminMembers } from './pages/admin/AdminMembers'
import { AdminMemberships } from './pages/admin/AdminMemberships'
import { AdminPlans } from './pages/admin/AdminPlans'

export default function App() {
  if (!isSupabaseConfigured) {
    return (
      <div className="shell">
        <Setup />
      </div>
    )
  }

  return (
    <AuthProvider>
      <HashRouter>
        <PostAuthRedirect />
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Navigate to="/login" replace />} />
            <Route path="/pricing" element={<Pricing />} />
            <Route element={<RequireAuth />}>
              <Route path="/checkout/:orderId" element={<Checkout />} />
              <Route path="/access" element={<Access />} />
              <Route path="/account" element={<Account />} />
            </Route>
            <Route element={<RequireSuperAdmin />}>
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<AdminHome />} />
                <Route path="plans" element={<AdminPlans />} />
                <Route path="memberships" element={<AdminMemberships />} />
                <Route path="codes" element={<AdminCodes />} />
                <Route path="members" element={<AdminMembers />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </HashRouter>
    </AuthProvider>
  )
}
