import {
  IconAdjustmentsHorizontal, IconAlertTriangle, IconArrowsExchange, IconBasket, IconBellRinging, IconBuildingSkyscraper, IconChartLine, IconCoins,
  IconCreditCard, IconFileDescription, IconHistory, IconLayoutDashboard, IconPercentage, IconSend2, IconShieldCheck, IconUser, IconUsersGroup, IconWallet,
  type Icon,
} from '@tabler/icons-react'
import type { Session } from '@/lib/auth'
import type { Bank } from '@/types/bank'

export interface MenuItem {
  to: string
  title: string
  icon: Icon
}

export interface MenuGroup {
  title: string
  items: MenuItem[]
}

type Department = Bank['Department']

const customer: MenuGroup[] = [
  {
    title: 'Menu',
    items: [
      { to: '/', title: 'Overview', icon: IconLayoutDashboard },
      { to: '/accounts', title: 'Accounts', icon: IconWallet },
      { to: '/cards', title: 'Cards', icon: IconCreditCard },
      { to: '/transfers', title: 'Transfers', icon: IconSend2 },
      { to: '/transactions', title: 'Transactions', icon: IconHistory },
    ],
  },
  {
    title: 'Services',
    items: [
      { to: '/loans', title: 'Loans', icon: IconCoins },
      { to: '/exchange', title: 'Exchange', icon: IconArrowsExchange },
    ],
  },
]

const customers: MenuItem = { to: '/staff/customers', title: 'Customers', icon: IconUsersGroup }
const transactions: MenuItem = { to: '/staff/transactions', title: 'Transactions', icon: IconHistory }

/** The pages of every department. The server checks the access again. */
export const departments: Record<Exclude<Department, 'admin'>, { title: string; icon: Icon; pages: MenuItem[] }> = {
  onboarding: { title: 'Onboarding', icon: IconFileDescription, pages: [{ to: '/staff/onboarding', title: 'Applications', icon: IconFileDescription }] },
  compliance: { title: 'Compliance', icon: IconShieldCheck, pages: [{ to: '/staff/compliance', title: 'Applications', icon: IconShieldCheck }] },
  core_banking: { title: 'Core Banking', icon: IconWallet, pages: [{ to: '/staff/accounts', title: 'Accounts', icon: IconWallet }, transactions] },
  payments: { title: 'Payments', icon: IconSend2, pages: [{ to: '/staff/payments', title: 'Payments', icon: IconSend2 }, transactions] },
  monitoring: {
    title: 'Monitoring',
    icon: IconBellRinging,
    pages: [
      { to: '/staff/alerts', title: 'Alerts', icon: IconBellRinging },
      { to: '/staff/cases', title: 'Cases', icon: IconFileDescription },
      { to: '/staff/rules', title: 'Rules', icon: IconAdjustmentsHorizontal },
      transactions,
    ],
  },
  cards: { title: 'Cards', icon: IconCreditCard, pages: [{ to: '/staff/card-requests', title: 'Card requests', icon: IconCreditCard }] },
  loans: {
    title: 'Loans',
    icon: IconCoins,
    pages: [
      { to: '/staff/loan-applications', title: 'Applications', icon: IconFileDescription },
      { to: '/staff/loans', title: 'Loans', icon: IconCoins },
      { to: '/staff/overdue', title: 'Overdue loans', icon: IconAlertTriangle },
      { to: '/staff/tariffs', title: 'Tariffs', icon: IconPercentage },
    ],
  },
  treasury: {
    title: 'Treasury',
    icon: IconChartLine,
    pages: [
      { to: '/staff/rates', title: 'Exchange rates', icon: IconChartLine },
      { to: '/staff/spreads', title: 'Spreads', icon: IconPercentage },
    ],
  },
}

const admin: MenuGroup[] = [
  { title: 'Departments', items: Object.values(departments).map(({ title, icon, pages }) => ({ title, icon, to: pages[0].to })) },
  {
    title: 'Bank',
    items: [
      customers,
      { to: '/staff/employees', title: 'Employees', icon: IconUser },
      { to: '/staff/departments', title: 'Departments', icon: IconBuildingSkyscraper },
      { to: '/staff/test-payment', title: 'Test payments', icon: IconBasket },
    ],
  },
]

export function menuFor(session: Session): MenuGroup[] {
  if (session.kind === 'customer') return customer
  if (session.department === 'admin') return admin
  return [{ title: '', items: [...(session.department ? departments[session.department].pages : []), customers] }]
}

/** The first page after sign-in. */
export function homeOf(session: Session) {
  return menuFor(session)[0].items[0].to
}

const isInside = (path: string, page: string) => path === page || path.startsWith(`${page}/`)

/** The administrator opens a department and sees its pages as tabs. */
export function tabsFor(session: Session, path: string): MenuItem[] {
  if (session.department !== 'admin') return []
  const department = Object.values(departments).find(({ pages }) => pages.some((page) => isInside(path, page.to)))
  return department && department.pages.length > 1 ? department.pages : []
}

/** For the administrator a department stays marked on all its pages. */
export function isCurrent(session: Session, item: MenuItem, path: string) {
  if (item.to === '/') return path === '/'
  if (isInside(path, item.to)) return true
  return tabsFor(session, path)[0]?.to === item.to
}
