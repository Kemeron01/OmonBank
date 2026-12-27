import { fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, test } from 'vitest'
import { monthlyPayment, nextPayment } from '@/features/loans/loan'
import { customer, open, serve } from '@/test/server'
import type { Bank } from '@/types/bank'

const tariff: Bank['LoanTariff'] = { tariff_id: '1', interest_rate: '24.0000', max_amount: 10_000_000_000, currency_code: 'UZS', term: 12, late_fee: 5_000_000 }
const account = { account_no: '20208000100000014821', currency_code: 'UZS', type: 'checking', status: 'active', current_balance: 900_000_000, hold_balance: 0, available_balance: 900_000_000, opened_at: '2026-12-01T10:00:00Z' }
const row = (no: number, due: number, paid: number, status: Bank['InstallmentStatus']) => ({ installment_no: no, due_date: `2026-1${no}-15`, amount_due: due, amount_paid: paid, status })
const loan: Bank['LoanDetails'] = {
  loan_id: '5', loan_application_id: '2', account_no: account.account_no, currency_code: 'UZS', principal: 1_200_000_000, remaining_debt: 300, start_date: '2026-09-15', status: 'overdue',
  installments: [row(0, 100, 100, 'paid'), row(1, 150, 30, 'overdue'), row(2, 100, 0, 'upcoming')],
}

test('the estimate is the same as the schedule of the server', () => {
  // 12,000,000 UZS for 12 months at 24% gives 1,134,715.16 a month on the server.
  expect(monthlyPayment(1_200_000_000, tariff)).toBe(113_471_516)
  expect(monthlyPayment(1200, { ...tariff, interest_rate: '0.0000' })).toBe(100)
})

test('the next payment is everything overdue, or the first open installment', () => {
  expect(nextPayment(loan)).toEqual({ overdue: true, date: '2026-11-15', amount: 120 })
  expect(nextPayment({ ...loan, installments: [row(0, 100, 100, 'paid'), row(1, 100, 40, 'partly_paid'), row(2, 100, 0, 'upcoming')] })).toMatchObject({ overdue: false, amount: 60 })
  expect(nextPayment({ ...loan, installments: [row(0, 100, 100, 'paid')] })).toBeNull()
})

test('a repayment shows how the bank divided the money', async () => {
  const calls = serve({
    'GET /auth/session': customer, 'GET /me/accounts': [account], 'GET /me/loans/5': loan,
    'POST /me/loans/5/payments': { transaction_id: '44', late_fee_paid: 50, interest_paid: 30, principal_paid: 40, remaining_debt: 180 },
  })
  open('/loans/5/repay')
  await waitFor(() => expect(screen.getByRole('button', { name: 'Repay 1.20 UZS' })).toBeEnabled())
  fireEvent.click(screen.getByRole('button', { name: 'Repay 1.20 UZS' }))
  expect(await screen.findByText('The payment is received')).toBeInTheDocument()
  expect(screen.getByText('1.80 UZS')).toBeInTheDocument()
  const call = calls.find((item) => item.request === 'POST /me/loans/5/payments')
  expect(call?.body).toEqual({ from_account_no: account.account_no, amount: 120 })
  expect(call?.headers.get('Idempotency-Key')).toBeTruthy()
})

test('an application needs a sum within the offer', async () => {
  const calls = serve({ 'GET /auth/session': customer, 'GET /me/accounts': [account], 'GET /loan-tariffs': [tariff], 'POST /me/loan-applications': {}, 'GET /me/loans': [], 'GET /me/loan-applications': [] })
  open('/loans/new')
  const amount = await screen.findByLabelText('Amount')
  fireEvent.change(amount, { target: { value: '100,000,001' } })
  expect(await screen.findByText('The offer allows up to 100,000,000 UZS.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Send application' })).toBeDisabled()
  fireEvent.change(amount, { target: { value: '12,000,000' } })
  await waitFor(() => expect(screen.getByRole('button', { name: 'Send application' })).toBeEnabled())
  fireEvent.click(screen.getByRole('button', { name: 'Send application' }))
  await waitFor(() => expect(calls.find((call) => call.request === 'POST /me/loan-applications')?.body).toEqual({ tariff_id: '1', account_no: account.account_no, amount: 1_200_000_000 }))
})
