import type { ComponentType, SVGProps } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router'
import {
  IconActivity,
  IconBuilding,
  IconCard,
  IconGlobe,
  IconHome,
  IconLoan,
  IconLogOut,
  IconShield,
  IconTransfer,
  IconUser,
  IconWallet,
} from '@/components/ui/Icons'
import { useAuth } from '@/lib/useAuth'

interface NavItem {
  to: string
  label: string
  end?: boolean
  depts?: string[]
  icon?: ComponentType<SVGProps<SVGSVGElement>>
}

const customerLinks: NavItem[] = [
  { to: '/', label: 'Overview', end: true, icon: IconHome },
  { to: '/accounts', label: 'Accounts', icon: IconWallet },
  { to: '/payments', label: 'Payments', icon: IconTransfer },
  { to: '/cards', label: 'Cards', icon: IconCard },
  { to: '/loans', label: 'Loans', icon: IconLoan },
  { to: '/rates', label: 'FX Rates', icon: IconGlobe },
  { to: '/profile', label: 'Profile', icon: IconUser },
]

const staffPrimaryLinks: NavItem[] = [
  { to: '/', label: 'Overview', end: true, icon: IconHome },
  { to: '/staff/customers', label: 'Customers', icon: IconUser },
  { to: '/staff/onboarding', label: 'Compliance', depts: ['onboarding', 'compliance'], icon: IconShield },
  { to: '/staff/core-banking', label: 'Core Banking', depts: ['core_banking', 'monitoring', 'payments'], icon: IconWallet },
  { to: '/staff/monitoring', label: 'Monitoring', depts: ['monitoring'], icon: IconActivity },
  { to: '/staff/admin', label: 'Departments', depts: ['admin'], icon: IconBuilding },
]

const staffDeptLinks: NavItem[] = [
  { to: '/staff/onboarding', label: 'Onboarding & KYC', depts: ['onboarding', 'compliance'] },
  { to: '/staff/core-banking', label: 'Accounts & Ledger', depts: ['core_banking', 'monitoring', 'payments'] },
  { to: '/staff/payments', label: 'Payments & Settlement', depts: ['payments'] },
  { to: '/staff/monitoring', label: 'Fraud & Cases', depts: ['monitoring'] },
  { to: '/staff/cards', label: 'Cards Operations', depts: ['cards', 'monitoring'] },
  { to: '/staff/loans', label: 'Loans & Delinquency', depts: ['loans'] },
  { to: '/staff/treasury', label: 'Treasury & FX', depts: ['treasury'] },
  { to: '/staff/admin', label: 'Staff & Admin', depts: ['admin'] },
  { to: '/rates', label: 'Published FX' },
]

export function Layout() {
  const { session, logout } = useAuth()
  const navigate = useNavigate()

  const dept = session?.department ?? ''
  const allow = (item: NavItem) => !item.depts || dept === 'admin' || item.depts.includes(dept)
  const topLinks = session?.kind === 'employee' ? staffPrimaryLinks.filter(allow) : customerLinks
  const subLinks = session?.kind === 'employee' ? staffDeptLinks.filter(allow) : []

  const dotClass =
    session?.kind === 'employee'
      ? 'status-dot'
      : session?.customer_status === 'active'
        ? 'status-dot'
        : session?.customer_status === 'rejected' || session?.customer_status === 'blocked'
          ? 'status-dot rejected'
          : 'status-dot pending'

  async function handleLogout() {
    await logout()
    navigate('/login')
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <NavLink to="/" className="brand">
            <img src="/omonbank-mark.png" alt="OmonBank" className="brand-logo-img" />
            <span>OmonBank</span>
          </NavLink>

          <nav className="topnav" aria-label="Primary navigation">
            {topLinks.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => `topnav-link${isActive ? ' active' : ''}`}
                >
                  {Icon && <Icon />}
                  <span>{item.label}</span>
                </NavLink>
              )
            })}
          </nav>

          {session && (
            <div className="topbar-right">
              <div className="user-pill" title={session.email}>
                <span className={dotClass} />
                <span>{session.display_name}</span>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogout} title="Sign out">
                <IconLogOut width={15} height={15} />
                <span>Sign out</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {subLinks.length > 0 && (
        <div className="subbar">
          <nav className="subbar-inner" aria-label="Bank departments">
            {subLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `subnav-link${isActive ? ' active' : ''}`}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      )}

      <main className="main-area">
        <Outlet />
      </main>
    </div>
  )
}
