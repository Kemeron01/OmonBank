import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, test } from 'vitest'
import { AppRoutes } from '@/app/routes'

test.each([
  ['/', 'OmonBank'],
  ['/unknown', 'Страница не найдена'],
])('%s shows the heading "%s"', (path, heading) => {
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  )
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(heading)
})
