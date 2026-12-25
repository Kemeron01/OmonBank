import { afterEach, expect, test, vi } from 'vitest'
import { apiFetch } from '@/lib/api'

afterEach(() => vi.unstubAllGlobals())

function stubResponse(response: Response) {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(response)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

test('returns parsed JSON and sends a JSON body', async () => {
  const fetchMock = stubResponse(Response.json({ ok: true }))
  await expect(apiFetch('/ping', { method: 'POST', body: '{}' })).resolves.toEqual({ ok: true })

  const [url, init] = fetchMock.mock.calls[0]
  expect(url).toBe('/api/ping')
  expect(new Headers(init?.headers).get('Content-Type')).toBe('application/json')
})

test('handles an empty response', async () => {
  stubResponse(new Response(null, { status: 204 }))
  await expect(apiFetch('/ping')).resolves.toBeUndefined()
})

test('throws ApiError on a failed response', async () => {
  stubResponse(new Response('nope', { status: 403 }))
  await expect(apiFetch('/ping')).rejects.toMatchObject({ name: 'ApiError', status: 403, body: 'nope' })
})
