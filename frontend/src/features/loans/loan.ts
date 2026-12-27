import { useApi } from '@/lib/data'
import { formatPercent } from '@/lib/format'
import type { Bank } from '@/types/bank'

export const useTariffs = () => useApi<Bank['LoanTariff'][]>('/loan-tariffs')

export const tariffText = (tariff?: Bank['LoanTariff']) => (tariff ? `${formatPercent(tariff.interest_rate)} a year • ${tariff.term} months` : '')

/** The same formula as on the server: equal monthly payments. Only an estimate. */
export function monthlyPayment(amount: number, tariff: Bank['LoanTariff']) {
  const rate = Number(tariff.interest_rate) / 1200
  if (rate === 0) return Math.round(amount / tariff.term)
  const growth = (1 + rate) ** tariff.term
  return Math.round((amount * rate * growth) / (growth - 1))
}

/** What to pay first: all overdue installments, or the next one. */
export function nextPayment(loan: Bank['LoanDetails']) {
  const open = loan.installments.filter((row) => row.amount_paid < row.amount_due)
  const overdue = open.filter((row) => row.status === 'overdue')
  const rows = overdue.length > 0 ? overdue : open.slice(0, 1)
  if (rows.length === 0) return null
  return { overdue: overdue.length > 0, date: rows[0].due_date, amount: rows.reduce((sum, row) => sum + row.amount_due - row.amount_paid, 0) }
}
