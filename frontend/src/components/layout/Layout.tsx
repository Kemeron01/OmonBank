import { NavLink, Outlet, useNavigate } from 'react-router'
import { useAuth } from '@/lib/useAuth'
import { StatusBadge } from '@/components/ui/StatusBadge'

const customerLinks = [
  { to: '/', label: 'Overview', end: true },
  { to: '/accounts', label: 'Accounts' },
  { to: '/payments', label: 'Payments' },
  { to: '/cards', label: 'Cards' },
  { to: '/loans', label: 'Loans' },
  { to: '/rates', label: 'FX Rates' },
  { to: '/profile', label: 'Profile & KYC' },
]

const staffLinks = [
  { to: '/', label: 'Overview', end: true },
  { to: '/staff', label: 'Staff Console' },
  { to: '/rates', label: 'FX Rates' },
]

export function Layout() {
  const { session, logout } = useAuth()
  const navigate = useNavigate()

  const links = session?.kind === 'employee' ? staffLinks : customerLinks

  async function handleLogout() {
    await logout()
    navigate('/login')
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <NavLink to="/" className="brand">
          <span className="brand-mark">O</span>
          <span>OmonBank</span>
        </NavLink>

        <nav className="nav-group" aria-label="Main navigation">
          <div className="nav-label">{session?.kind === 'employee' ? 'Staff Portal' : 'Digital Banking'}</div>
          {links.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {session && (
          <div className="sidebar-footer">
            <div className="user-chip">
              <strong>{session.display_name}</strong>
              <span>{session.email}</span>
              <div style={{ marginTop: 6 }}>
                <StatusBadge status={session.kind === 'employee' ? session.department ?? 'employee' : session.customer_status ?? 'pending'} />
              </div>
            </div>
            <button type="button" className="btn btn-ghost-dark btn-sm" onClick={handleLogout}>
              Sign out
            </button>
          </div>
        )}
      </aside>

      <main className="main-area">
        <Outlet />
      </main>
    </div>
  )
}
