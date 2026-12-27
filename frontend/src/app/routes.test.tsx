import { fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, test } from 'vitest'
import { customer, employee, open, Refusal, serve } from '@/test/server'

const guest = new Refusal(401, { code: 'unauthorized', message: 'Please sign in.' })
const profile = { customer_id: '1', type: 'individual', email: 'aziz@example.com', phones: ['+998901234567'], address: { street: 'S', city: 'C', zip: '1' }, status: 'pending', first_name: 'Aziz', last_name: 'Karimov', birth_date: '2000-01-15' }

test('a guest sees the sign-in page and returns to the asked page', async () => {
  const calls = serve({ 'GET /auth/session': guest, 'POST /auth/login': customer, 'GET /me/profile': profile, 'GET /me/documents': [], 'GET /me/registration-applications': [] })
  open('/profile')
  fireEvent.change(await screen.findByLabelText('Email'), { target: { value: ' aziz@example.com ' } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret-password' } })
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(await screen.findByRole('heading', { name: 'Profile' })).toBeInTheDocument()
  expect(calls.find((call) => call.request === 'POST /auth/login')?.body).toEqual({ email: 'aziz@example.com', password: 'secret-password' })
})

test('a wrong password shows the message of the server', async () => {
  serve({ 'GET /auth/session': guest, 'POST /auth/login': new Refusal(401, { code: 'invalid_credentials', message: 'The email or password is wrong.' }) })
  open('/login')
  fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'a@b.uz' } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'x' } })
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('The email or password is wrong.')
})

test('registration shows errors next to the fields', async () => {
  const calls = serve({ 'GET /auth/session': guest, 'POST /auth/register': new Refusal(422, { code: 'validation_failed', message: 'Check the form.', fields: { 'address.zip': 'Is required.', owners: 'Must have from 1 to 20 owners.' } }) })
  open('/register')
  fireEvent.click(await screen.findByRole('button', { name: 'Company' }))
  fireEvent.submit(screen.getByRole('button', { name: 'Create account' }).closest('form')!)
  expect(await screen.findByText('Is required.')).toBeInTheDocument()
  expect(screen.getByText('Must have from 1 to 20 owners.')).toBeInTheDocument()
  expect(calls.at(-1)?.body).toMatchObject({ type: 'corporate', owners: [] })
  expect(calls.at(-1)?.body).not.toHaveProperty('first_name')
})

test('sign out clears the data', async () => {
  serve({ 'GET /auth/session': customer, 'GET /me/profile': profile, 'GET /me/documents': [], 'GET /me/registration-applications': [], 'POST /auth/logout': () => undefined })
  open('/profile')
  fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }))
  expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  expect(screen.queryByText('Aziz Karimov')).not.toBeInTheDocument()
})

test('a failed sign out does not pretend to work', async () => {
  serve({ 'GET /auth/session': customer, 'GET /me/profile': profile, 'GET /me/documents': [], 'GET /me/registration-applications': [], 'POST /auth/logout': new Refusal(500, {}) })
  open('/profile')
  fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }))
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Profile' })).toBeInTheDocument())
  expect(screen.queryByRole('heading', { name: 'Sign in' })).not.toBeInTheDocument()
})

test('the menu depends on the department', async () => {
  serve({ 'GET /auth/session': employee('loans') })
  open('/nowhere')
  expect(await screen.findByRole('link', { name: 'Overdue loans' })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Alerts' })).not.toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
})

test('the server is down', async () => {
  serve({ 'GET /auth/session': new Refusal(404, { code: 'x', message: 'Broken.' }) })
  open('/')
  await waitFor(() => expect(screen.getByText('Not found')).toBeInTheDocument())
})
