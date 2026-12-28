import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { expect, test } from 'vitest'
import { customer, open, Refusal, serve } from '@/test/server'

// test account
const account = (no: string, currency: string, available: number) => ({ account_no: no, currency_code: currency, type: 'checking', status: 'active', current_balance: available + 500, hold_balance: 500, available_balance: available, opened_at: '2026-12-01T10:00:00Z' })
const usd = account('20208840100000017053', 'USD', 125_000)
const uzs = account('20208000100000014821', 'UZS', 1_248_000_000)
const other = '20208000100000013916'
const paid = { payment_id: '7', from_account_no: usd.account_no, type: 'inner', to_account_no: other, amount: 1050, purpose: '', status: 'completed', transaction_id: '9', created_at: '2026-12-26T10:42:00Z' }
const base = { 'GET /auth/session': customer, 'GET /me/accounts': [usd, uzs], 'GET /me/payments/7': paid, 'GET /exchange-rates': [] }
// type text
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

test('a transfer goes through review and keeps one key after a lost answer', async () => {
  let tries = 0
  const calls = serve({
    ...base,
    'POST /me/payments/quote': { amount: 1050, currency_code: 'USD', receiver_amount: 13_461_000, receiver_currency_code: 'UZS', rate: '12820.0000' },
    'POST /me/payments': () => (++tries === 1 ? new Refusal(502, {}) : paid),
  })
  open('/transfers/new')
  await screen.findByRole('heading', { name: 'New transfer' })
  type('Account number', '2020 8000 1000 0001 3916')
  type('Amount', '10.50')
  expect(await screen.findByText('134,610 UZS')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Review transfer' }))
  const confirm = await screen.findByRole('button', { name: 'Confirm and send 10.50 USD' })
  fireEvent.click(confirm)
  await waitFor(() => expect(tries).toBe(1))
  await waitFor(() => expect(screen.getByRole('button', { name: /Confirm and send/ })).toBeEnabled())
  fireEvent.click(screen.getByRole('button', { name: /Confirm and send/ }))
  expect(await screen.findByText('Transfer completed')).toBeInTheDocument()

  const sent = calls.filter((call) => call.request === 'POST /me/payments')
  expect(sent).toHaveLength(2)
  expect(sent[0].headers.get('Idempotency-Key')).toBe(sent[1].headers.get('Idempotency-Key'))
  expect(sent[1].body).toEqual({ from_account_no: usd.account_no, type: 'inner', to_account_no: other, amount: 1050, purpose: '' })
})

test('a transfer does not go further with a wrong sum or an unknown account', async () => {
  const calls = serve({ ...base, 'POST /me/payments/quote': new Refusal(404, { code: 'not_found', message: 'Not found.' }) })
  open('/transfers/new')
  await screen.findByRole('heading', { name: 'New transfer' })
  type('Account number', other)
  type('Amount', '1250.01')
  expect(await screen.findByText('Not enough money on the account.')).toBeInTheDocument()
  expect(await screen.findByText('There is no such account in OmonBank.')).toBeInTheDocument()
  type('Amount', '5')
  fireEvent.submit(screen.getByLabelText('Amount').closest('form')!)
  await waitFor(() => expect(calls.filter((call) => call.request.endsWith('/quote')).length).toBeGreaterThan(1))
  expect(screen.getByRole('heading', { name: 'New transfer' })).toBeInTheDocument()
})

test('a transfer on hold can be cancelled', async () => {
  let status = 'held'
  serve({ ...base, 'GET /me/payments/7': () => ({ ...paid, status }), 'POST /me/payments/7/cancel': () => { status = 'cancelled'; return { ...paid, status } } })
  open('/transfers/7')
  fireEvent.click(await screen.findByRole('button', { name: 'Cancel transfer' }))
  fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel transfer' }))
  expect(await screen.findByText('The money is available on your account again.')).toBeInTheDocument()
})

test('an exchange is a transfer between own accounts', async () => {
  const calls = serve({
    ...base,
    'POST /me/payments/quote': { amount: 10_000, currency_code: 'USD', receiver_amount: 128_200_000, receiver_currency_code: 'UZS', rate: '12820.0000' },
    'POST /me/payments': paid,
  })
  open('/exchange')
  await screen.findByLabelText('You pay')
  type('You pay', '100')
  await waitFor(() => expect(screen.getByLabelText('You receive')).toHaveValue('1,282,000'))
  expect(screen.getByText('1 USD = 12,820.00 UZS')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Review exchange' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Exchange 100.00 USD' }))
  await screen.findByText('Transfer completed')
  expect(calls.find((call) => call.request === 'POST /me/payments')?.body).toMatchObject({ type: 'inner', from_account_no: usd.account_no, to_account_no: uzs.account_no, amount: 10_000 })
})

test('the history shows directions, filters by type and marks cancelled sums', async () => {
  const row = { transaction_id: '1', type: 'inner', amount: 5000, currency_code: 'USD', direction: 'in', status: 'completed', description: 'Gift', created_at: '2026-12-26T10:42:00Z', card_id: null, payment_id: null }
  const calls = serve({ ...base, [`GET /me/accounts/${usd.account_no}/transactions`]: { items: [row, { ...row, transaction_id: '2', type: 'outer', direction: 'out', status: 'cancelled', description: 'Rent' }], total: 2 } })
  open('/transactions')
  expect(await screen.findByText('+50.00 USD')).toHaveClass('text-green')
  expect(screen.getByText('−50.00 USD')).toHaveClass('line-through')
  fireEvent.click(screen.getByRole('button', { name: 'Loan repayment' }))
  await waitFor(() => expect(calls.at(-1)?.request).toContain('type=loan_payback'))
})
