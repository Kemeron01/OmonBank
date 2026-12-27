import type { Bank } from '@/types/bank'

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api'

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  /** Messages for single form fields, for example { amount: 'Must be greater than 0.' } */
  readonly fields: Record<string, string>

  constructor(status: number, body: Partial<Bank['Error']> = {}) {
    super(body.message ?? 'The server does not answer. Try again in a minute.')
    this.name = 'ApiError'
    this.status = status
    this.code = body.code ?? 'unknown'
    this.fields = body.fields ?? {}
  }
}

interface Options {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  /** Money requests need a key, so that a repeated request does not pay twice. */
  idempotencyKey?: string
}

/** Sends a JSON request to the backend. Throws ApiError if it fails. */
export async function api<T>(path: string, { method = 'GET', body, idempotencyKey }: Options = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey

  let response: Response
  try {
    response = await fetch(BASE_URL + path, {
      method,
      headers,
      credentials: 'include',
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0)
  }
  const text = await response.text()
  let data: unknown
  try {
    data = text ? JSON.parse(text) : undefined
  } catch {
    // A proxy may answer with an HTML page instead of JSON.
  }
  if (!response.ok) throw new ApiError(response.status, data as Bank['Error'])
  return data as T
}

/** Builds a query string and skips empty values. */
export function query(values: Record<string, string | number | boolean | undefined>) {
  const params = new URLSearchParams()
  for (const [name, value] of Object.entries(values)) {
    if (value !== undefined && value !== '') params.set(name, String(value))
  }
  const text = params.toString()
  return text ? `?${text}` : ''
}
