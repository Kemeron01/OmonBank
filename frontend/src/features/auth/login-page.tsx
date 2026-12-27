import { IconArrowRight, IconLock, IconMail } from '@tabler/icons-react'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Note } from '@/components/ui/note'
import { AuthLayout } from '@/features/auth/auth-layout'
import { api, ApiError } from '@/lib/api'
import { sessionKey, type Session } from '@/lib/auth'

export function LoginPage() {
  const client = useQueryClient()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function signIn() {
    setBusy(true)
    setError('')
    try {
      // The router opens the right page as soon as the session is known.
      client.setQueryData(sessionKey, await api<Session>('/auth/login', { method: 'POST', body: { email: email.trim(), password } }))
    } catch (reason) {
      setError((reason as ApiError).message)
      setPassword('')
      setBusy(false)
    }
  }

  return (
    <AuthLayout kind="login" title="Sign in">
      <p className="-mt-4 text-muted">For customers and employees.</p>
      {error && <Note kind="error" title={error} />}
      <form className="flex flex-col gap-5" onSubmit={(event) => { event.preventDefault(); void signIn() }}>
        <Field label="Email" type="email" autoComplete="username" required autoFocus icon={IconMail} value={email} onChange={setEmail} />
        <Field label="Password" type="password" autoComplete="current-password" required icon={IconLock} value={password} onChange={setPassword} />
        <Button type="submit" full disabled={busy}><IconArrowRight />{busy ? 'Signing in…' : 'Sign in'}</Button>
      </form>
      <p className="border-t pt-5 text-center text-[14px] text-muted">
        New to OmonBank? <Link to="/register" className="font-semibold text-blue hover:text-blue-dark">Create an account</Link>
      </p>
    </AuthLayout>
  )
}
