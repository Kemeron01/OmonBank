import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { vi } from 'vitest'
import { AppRoutes } from '@/app/routes'
import type { Session } from '@/lib/auth'
import { createQueryClient } from '@/lib/query-client'

type Answer = unknown | ((body: unknown) => unknown)

export class Refusal {
  readonly status: number
  readonly body: unknown

  constructor(status: number, body: unknown) {
    this.status = status
    this.body = body
  }
}

export const customer: Session = {
  kind: 'customer', email: 'aziz@example.com', display_name: 'Aziz Karimov', customer_id: '1', customer_status: 'active', employee_id: null, department: null,
}

export function employee(department: NonNullable<Session['department']>): Session {
  return { kind: 'employee', email: 'staff@example.com', display_name: 'Nodira Saidova', customer_id: null, customer_status: null, employee_id: '2', department }
}

/** Answers requests like "GET /me/accounts". Everything else gets 404. */
export function serve(answers: Record<string, Answer>) {
  const calls: { request: string; body: unknown; headers: Headers }[] = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const request = `${init.method ?? 'GET'} ${url.replace('/api', '')}`
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : undefined
    calls.push({ request, body, headers: new Headers(init.headers) })
    const answer = answers[request] ?? answers[request.split('?')[0]] ?? new Refusal(404, { code: 'not_found', message: 'Not found.' })
    const result = typeof answer === 'function' ? answer(body) : answer
    if (result === undefined) return new Response(null, { status: 204 })
    return result instanceof Refusal ? Response.json(result.body, { status: result.status }) : Response.json(result)
  })
  return calls
}

export function open(path: string) {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
