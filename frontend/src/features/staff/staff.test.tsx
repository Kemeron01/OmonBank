import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { expect, test } from 'vitest'
import { entriesWithCurrency } from '@/features/staff/ledger/entries'
import { spreadStates } from '@/features/staff/treasury/spread'
import { employee, open, Refusal, serve } from '@/test/server'
import type { Bank } from '@/types/bank'

const person = { customer_id: '5', type: 'individual', email: 'd@example.com', phones: ['+998901234567'], address: { street: 'S', city: 'C', zip: '1' }, status: 'pending', first_name: 'Dilshod', last_name: 'Aliyev', birth_date: '2001-05-14', risk_rating: null as string | null }
const lists = [{ list_id: '1', name: 'Sanctions list', type: 'sanctions' }, { list_id: '2', name: 'PEP list', type: 'pep' }]

test('an employee cannot open a page of another department', async () => {
  const calls = serve({ 'GET /auth/session': employee('loans') })
  open('/staff/rates')
  expect(await screen.findByText('This section belongs to another department.')).toBeInTheDocument()
  expect(calls.every((call) => !call.request.includes('exchange-rates'))).toBe(true)
})

test('the administrator sees every department and tabs inside it', async () => {
  serve({ 'GET /auth/session': employee('admin'), 'GET /staff/loans': { items: [], total: 0 } })
  open('/staff/loans')
  expect(await screen.findByRole('link', { name: 'Tariffs' })).toBeInTheDocument()
  for (const name of ['Onboarding', 'Compliance', 'Core Banking', 'Payments', 'Monitoring', 'Cards', 'Treasury', 'Employees']) expect(screen.getByRole('link', { name })).toBeInTheDocument()
})

test('a finished data check says that Compliance is next', async () => {
  const details = { application: { application_id: '9', customer_id: '5', channel: 'web', submitted_at: '2026-12-26T09:04:00Z', status: 'submitted' }, customer: person, documents: [], verifications: [] as unknown[], compliance_check: null, screenings: [] }
  serve({
    'GET /auth/session': employee('admin'), 'GET /staff/registration-applications/9': () => structuredClone(details),
    'POST /staff/registration-applications/9/verifications': (body: unknown) => { details.verifications.push({ verification_id: '1', verified_at: '2026-12-26T10:00:00Z', employee_id: '2', ...(body as object) }); return {} },
  })
  open('/staff/onboarding/9')
  expect(await screen.findByText('Waits for a data check')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Passed' }))
  expect(await screen.findByText('Waits for Compliance')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Passed' })).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Go to the compliance decision' })).toHaveAttribute('href', '/staff/compliance/9')
  fireEvent.click(screen.getByRole('button', { name: 'Change the result' }))
  expect(screen.getByRole('button', { name: 'Failed' })).toBeEnabled()
})

test('approval opens only after all checks', async () => {
  const details = { application: { application_id: '9', customer_id: '5', channel: 'web', submitted_at: '2026-12-26T09:04:00Z', status: 'submitted' }, customer: { ...person }, documents: [], verifications: [{ verification_id: '1', result: 'passed', verified_at: '2026-12-26T10:00:00Z', employee_id: '2' }], compliance_check: null, screenings: [] as unknown[] }
  const calls = serve({
    'GET /auth/session': employee('compliance'), 'GET /staff/watchlists': lists, 'GET /staff/registration-applications/9': () => structuredClone(details),
    'POST /staff/customers/5/screenings': (body: unknown) => { const { list_id, result } = body as { list_id: string; result: string }; details.screenings.push({ list_id, result, list_name: '', screened_at: '2026-12-26T10:10:00Z', employee_id: '3' }); return {} },
    'PUT /staff/customers/5/risk-rating': () => { details.customer.risk_rating = 'low'; return {} },
    'POST /staff/registration-applications/9/compliance-check': {},
  })
  open('/staff/compliance/9')
  expect(await screen.findByRole('button', { name: 'Approve' })).toBeDisabled()
  for (const list of lists) {
    fireEvent.click(within(await screen.findByRole('group', { name: list.name })).getByRole('button', { name: 'Clear' }))
    await waitFor(() => expect(within(screen.getByRole('group', { name: list.name })).getByRole('button', { name: 'Clear' })).toHaveAttribute('aria-pressed', 'true'))
  }
  expect(screen.getByRole('button', { name: 'Approve' })).toBeDisabled()
  fireEvent.click(within(screen.getByRole('group', { name: 'Risk rating' })).getByRole('button', { name: 'Low' }))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Approve' })).toBeEnabled())
  fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
  await waitFor(() => expect(calls.find((call) => call.request.endsWith('/compliance-check'))?.body).toEqual({ type: 'kyc', result: 'approved' }))
})

test('an analyst opens a case for chosen alerts', async () => {
  const alert = (id: string) => ({ alert_id: id, transaction_id: '7', rule_id: '1', case_id: null, alert_level: 'high', created_at: '2026-12-26T14:02:00Z' })
  const calls = serve({
    'GET /auth/session': employee('monitoring'), 'GET /staff/fraud-alerts': { items: [alert('1'), alert('2')], total: 2 }, 'GET /staff/monitoring-rules': [{ rule_id: '1', type: 'amount', max_value: 1_000_000 }],
    'GET /staff/transactions': { items: [], total: 1 }, 'GET /staff/transactions/7': { transaction_id: '7', type: 'outer', amount: 42_000_000_000, currency_code: 'UZS', status: 'held', description: 'Equipment', created_at: '2026-12-26T14:02:00Z', card_id: null, payment_id: '3', ledger_entries: [] },
    'GET /staff/investigation-cases': { items: [], total: 0 }, 'POST /staff/investigation-cases': new Refusal(409, { code: 'x', message: 'No.' }),
  })
  open('/staff/alerts')
  expect(await screen.findAllByText('Above 10,000.00 USD')).toHaveLength(2)
  expect(await screen.findAllByText('420,000,000 UZS')).toHaveLength(2)
  for (const button of screen.getAllByRole('button', { name: 'Select' })) fireEvent.click(button)
  fireEvent.click(screen.getByRole('button', { name: 'Open a case (2)' }))
  await waitFor(() => expect(calls.find((call) => call.request === 'POST /staff/investigation-cases')?.body).toEqual({ alert_ids: ['1', '2'] }))
})

test('a new employee gets a hire date and a changed one keeps the password', async () => {
  const worker = { employee_id: '4', first_name: 'Nodira', last_name: 'Ismailova', email: 'n@example.com', role: 'Loan Officer', department: 'loans', supervisor_id: null, hire_date: '2026-12-01' }
  const calls = serve({ 'GET /auth/session': employee('admin'), 'GET /staff/employees': { items: [worker], total: 1 }, 'PATCH /staff/employees/4': worker })
  open('/staff/employees/4')
  fireEvent.change(await screen.findByLabelText('Role'), { target: { value: 'Senior Loan Officer' } })
  expect(screen.queryByLabelText('First password')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(calls.find((call) => call.request.startsWith('PATCH'))?.body).toEqual({ first_name: 'Nodira', last_name: 'Ismailova', email: 'n@example.com', role: 'Senior Loan Officer', department: 'loans', supervisor_id: null }))
})

test('ledger entries of an exchange keep both currencies', () => {
  const entry = (entry_no: number, account_no: string, side: 'debit' | 'credit', amount: number) => ({ entry_no, account_no, side, amount })
  const entries = [
    entry(1, '20208000100000010001', 'debit', 129_300_000), entry(2, '17101860000000000001', 'credit', 129_300_000),
    entry(3, '17101840000000000001', 'debit', 10_000), entry(4, '20208000100000010002', 'credit', 10_000),
  ]
  expect(entriesWithCurrency({ ledger_entries: entries, currency_code: 'UZS' }).map((item) => item.currency)).toEqual(['UZS', 'UZS', 'USD', 'USD'])
  expect(entriesWithCurrency({ ledger_entries: [entry(1, '20208000100000010001', 'debit', 5), entry(2, '20208000100000020001', 'credit', 5)], currency_code: 'EUR' }).map((item) => item.currency)).toEqual(['EUR', 'EUR'])
})

test('one spread works at a time', () => {
  const spread = (spread_id: string, valid_from: string): Bank['Spread'] => ({ spread_id, buy_spread: '0.5', sell_spread: '0.5', valid_from })
  expect(spreadStates([spread('3', '2027-01-01T00:00:00Z'), spread('2', '2026-12-20T00:00:00Z'), spread('1', '2026-12-01T00:00:00Z')], new Date('2026-12-26T00:00:00Z'))).toEqual({ 3: 'planned', 2: 'now', 1: 'old' })
})
