import { NavLink, Outlet, useNavigate } from 'react-router'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { useAuth } from '@/lib/useAuth'

interface NavItem {
  to: string
  label: string
  end?: boolean
  depts?: string[]
}

const customerLinks: NavItem[] = [
  { to: '/', label: 'Overview', end: true },
  { to: '/accounts', label: 'Accounts & Ledger' },
  { to: '/payments', label: 'Payments & Transfers' },
  { to: '/cards', label: 'Cards' },
  { to: '/loans', label: 'Loans' },
  { to: '/rates', label: 'FX Rates' },
  { to: '/profile', label: 'Profile & KYC' },
]

const staffLinks: NavItem[] = [
  { to: '/', label: 'Staff Overview', end: true },
  { to: '/staff/customers', label: 'Customers Directory' },
  { to: '/staff/onboarding', label: 'Onboarding & Compliance', depts: ['onboarding', 'compliance'] },
  { to: '/staff/core-banking', label: 'Core Banking & Ledger', depts: ['core_banking', 'monitoring', 'payments'] },
  { to: '/staff/payments', label: 'Payments & Settlement', depts: ['payments'] },
  { to: '/staff/monitoring', label: 'Fraud Monitoring', depts: ['monitoring'] },
  { to: '/staff/cards', label: 'Cards Operations', depts: ['cards', 'monitoring'] },
  { to: '/staff/loans', label: 'Loans & Delinquency', depts: ['loans'] },
  { to: '/staff/treasury', label: 'Treasury & FX Rates', depts: ['treasury'] },
  { to: '/staff/admin', label: 'Departments & Staff', depts: ['admin'] },
  { to: '/rates', label: 'Published FX Rates' },
]

export function Layout() {
  const { session, logout } = useAuth()
  const navigate = useNavigate()

  const dept = session?.department ?? ''
  const links =
    session?.kind === 'employee'
      ? staffLinks.filter((item) => !item.depts || dept === 'admin' || item.depts.includes(dept))
      : customerLinks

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
          <div className="nav-label">{session?.kind === 'employee' ? 'Bank Operations (8 Depts)' : 'Digital Banking'}</div>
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
