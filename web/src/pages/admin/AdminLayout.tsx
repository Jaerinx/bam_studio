import { NavLink, Outlet } from 'react-router-dom'

export function AdminLayout() {
  return (
    <section className="stack-lg">
      <div>
        <p className="eyebrow">Super admin</p>
        <h1>Studio console</h1>
      </div>
      <nav className="subnav">
        <NavLink to="/admin" end>
          Overview
        </NavLink>
        <NavLink to="/admin/plans">Plans</NavLink>
        <NavLink to="/admin/memberships">Memberships</NavLink>
        <NavLink to="/admin/codes">Codes</NavLink>
        <NavLink to="/admin/members">Members</NavLink>
      </nav>
      <Outlet />
    </section>
  )
}
