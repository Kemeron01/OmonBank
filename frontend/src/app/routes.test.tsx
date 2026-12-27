import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, test, vi } from 'vitest'
import { AppRoutes } from '@/app/routes'
import { AuthProvider } from '@/lib/auth'

function renderAt(path: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <MemoryRouter initialEntries={[path]}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  )
}

test('unauthenticated user is redirected to login showing OmonBank', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 401 })))
  renderAt('/')
  expect(await screen.findByText(/Modern, Modular Digital Banking/i)).toBeInTheDocument()
  vi.unstubAllGlobals()
})

test('authenticated user sees OmonBank dashboard', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation((url: string) => {
      if (url.endsWith('/auth/session')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              kind: 'customer',
              email: 'aziz@example.com',
              display_name: 'Aziz Karimov',
              customer_id: '1024',
              customer_status: 'active',
              employee_id: null,
              department: null,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        )
      }
      if (url.includes('/me/payments')) {
        return Promise.resolve(new Response(JSON.stringify({ items: [], total: 0 }), { status: 200 }))
      }
      return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }))
    })
  )
  renderAt('/')
  expect(await screen.findByRole('heading', { name: 'OmonBank' })).toBeInTheDocument()
  vi.unstubAllGlobals()
})
