import { fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, test } from 'vitest'
import { customer, open, Refusal, serve } from '@/test/server'

const card = { card_id: '3', account_no: '20208000100000014821', masked_number: '**** **** **** 9042', type: 'debit', form: 'physical', expiry_date: '2029-09-30', status: 'active', limits: [{ limit_type: 'daily', max_amount: 500_000_000 }, { limit_type: 'international', max_amount: 0 }] }
const account = { account_no: card.account_no, currency_code: 'UZS', type: 'checking', status: 'active', current_balance: 100, hold_balance: 0, available_balance: 100, opened_at: '2026-12-01T10:00:00Z' }
const base = { 'GET /auth/session': customer, 'GET /me/accounts': [account], 'GET /me/cards': [card], 'GET /me/cards/3': card, 'GET /me/cards/3/status-history': [{ changed_at: '2026-12-01T10:00:00Z', status: 'inactive', reason: 'Issued' }], 'GET /me/card-requests': [] }

test('blocking sends the reason and asks for a new card', async () => {
  const calls = serve({ ...base, 'POST /me/cards/3/status': card, 'POST /me/card-requests': {} })
  open('/cards/3/block')
  fireEvent.click(await screen.findByLabelText(/Stolen/))
  fireEvent.change(screen.getByLabelText('Comment'), { target: { value: 'In the metro' } })
  fireEvent.click(screen.getByRole('button', { name: 'Block card' }))
  expect(await screen.findByRole('heading', { name: 'Cards' })).toBeInTheDocument()
  expect(calls.find((call) => call.request === 'POST /me/cards/3/status')?.body).toEqual({ action: 'block', reason: 'Stolen: In the metro' })
  expect(calls.find((call) => call.request === 'POST /me/card-requests')?.body).toMatchObject({ type: 'replacement', replaces_card_id: '3' })
})

test('a failed replacement does not hide that the card is blocked', async () => {
  serve({ ...base, 'POST /me/cards/3/status': card, 'POST /me/card-requests': new Refusal(409, { code: 'request_exists', message: 'Exists.' }) })
  open('/cards/3/block')
  fireEvent.click(await screen.findByRole('button', { name: 'Block card' }))
  expect(await screen.findByRole('heading', { name: 'Cards' })).toBeInTheDocument()
})

test('limits are saved in the smallest unit and a switch sends 0', async () => {
  const calls = serve({ ...base, 'PUT /me/cards/3/limits/daily': {}, 'PUT /me/cards/3/limits/online': {} })
  open('/cards/3')
  const daily = await screen.findByLabelText('Per day, limit')
  expect(daily).toHaveValue('5,000,000')
  fireEvent.change(daily, { target: { value: '6,000,000' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save the limit: Per day' }))
  await waitFor(() => expect(calls.find((call) => call.request === 'PUT /me/cards/3/limits/daily')?.body).toEqual({ max_amount: 600_000_000 }))
  expect(screen.getByRole('switch', { name: 'International payments' })).not.toBeChecked()
  fireEvent.click(screen.getByRole('switch', { name: 'Online payments' }))
  await waitFor(() => expect(calls.find((call) => call.request === 'PUT /me/cards/3/limits/online')?.body).toEqual({ max_amount: 0 }))
})
