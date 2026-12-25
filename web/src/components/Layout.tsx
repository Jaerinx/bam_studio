import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'

export function Layout() {
  const { session, isSuperAdmin, signOut } = useAuth()

  return (
    <div className="shell">
      <header className="topbar">
        <NavLink to="/" className="brand">
          BAM Studio
        </NavLink>
        <nav>
          <NavLink to="/pricing">Passes</NavLink>
          {session ? <NavLink to="/access">Today’s code</NavLink> : null}
          {session ? <NavLink to="/account">Account</NavLink> : null}
          {isSuperAdmin ? <NavLink to="/admin">Admin</NavLink> : null}
          {session ? (
            <button type="button" className="linkish" onClick={() => signOut()}>
              Sign out
            </button>
          ) : (
            <NavLink to="/login">Sign in</NavLink>
          )}
        </nav>
      </header>
      <main>
        <Outlet />
      </main>
    </div>
  )
}
