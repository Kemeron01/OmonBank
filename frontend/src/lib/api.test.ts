import { expect, test, vi } from 'vitest'
import { api, query } from '@/lib/api'

// fake answer
function stub(response: Response | Error) {
  const mock = vi.fn<typeof fetch>(async () => {
    if (response instanceof Error) throw response
    return response
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

test('sends JSON and the idempotency key', async () => {
  const mock = stub(Response.json({ ok: true }))
  await expect(api('/me/payments', { method: 'POST', body: { amount: 5 }, idempotencyKey: 'key-1' })).resolves.toEqual({ ok: true })
  const [url, init] = mock.mock.calls[0]
  expect(url).toBe('/api/me/payments')
  expect(init).toMatchObject({ method: 'POST', body: '{"amount":5}', headers: { 'Idempotency-Key': 'key-1', 'Content-Type': 'application/json' } })
})

test('an empty answer is not an error', async () => {
  stub(new Response(null, { status: 204 }))
  await expect(api('/auth/logout', { method: 'POST' })).resolves.toBeUndefined()
})

test('keeps the message and the fields of an error', async () => {
  stub(Response.json({ code: 'validation_failed', message: 'Check the form.', fields: { amount: 'Must be greater than 0.' } }, { status: 422 }))
  await expect(api('/x')).rejects.toMatchObject({ status: 422, code: 'validation_failed', message: 'Check the form.', fields: { amount: 'Must be greater than 0.' } })
})

test('explains a broken connection and an HTML answer', async () => {
  stub(new TypeError('Failed to fetch'))
  await expect(api('/x')).rejects.toMatchObject({ status: 0, message: expect.stringContaining('does not answer') })
  stub(new Response('<html>Bad gateway</html>', { status: 502 }))
  await expect(api('/x')).rejects.toMatchObject({ status: 502, fields: {} })
})

test('builds a query without empty values', () => {
  expect(query({ status: '', limit: 20, has_case: false, type: undefined })).toBe('?limit=20&has_case=false')
  expect(query({})).toBe('')
})
