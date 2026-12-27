import { useApi } from '@/lib/data'
import type { Bank, Page } from '@/types/bank'

type Department = Bank['Department']

/** All employees, for names of supervisors. The API gives up to 100 at once. */
export const useEmployees = () => useApi<Page<Bank['Employee']>>('/staff/employees?limit=100')

export const employeeName = (employee: Pick<Bank['Employee'], 'first_name' | 'last_name'>) => `${employee.first_name} ${employee.last_name}`

export const departmentChoices: { value: Department; title: string }[] = [
  { value: 'onboarding', title: 'Onboarding' },
  { value: 'compliance', title: 'Compliance' },
  { value: 'core_banking', title: 'Core Banking' },
  { value: 'payments', title: 'Payments' },
  { value: 'monitoring', title: 'Monitoring' },
  { value: 'cards', title: 'Cards' },
  { value: 'loans', title: 'Loans' },
  { value: 'treasury', title: 'Treasury' },
  { value: 'admin', title: 'Administration' },
]

/** What an employee of the department can do. */
export const access: Record<Department, string[]> = {
  onboarding: ['Check data and documents of new customers'],
  compliance: ['Screen customers against watchlists', 'Set the risk rating', 'Approve or reject customers'],
  core_banking: ['Freeze and close accounts', 'Put money on accounts', 'See the ledger'],
  payments: ['See payments and transactions'],
  monitoring: ['See fraud alerts and open cases', 'Release or block operations', 'Change monitoring rules'],
  cards: ['Approve or reject card requests', 'Freeze and block cards'],
  loans: ['Approve or reject loans', 'Add tariffs', 'Work with overdue loans'],
  treasury: ['Load and enter exchange rates', 'Set spreads'],
  admin: ['Everything in all departments', 'Add and change employees'],
}
