import { Navigate, Route, Routes, useLocation } from 'react-router'
import { NotFoundPage } from '@/app/not-found-page'
import { Logo } from '@/components/brand'
import { homeOf } from '@/components/layout/menu'
import { Shell } from '@/components/layout/shell'
import { Failure } from '@/components/ui/state'
import { LoginPage } from '@/features/auth/login-page'
import { RegisterPage } from '@/features/auth/register-page'
import { ContactsPage } from '@/features/profile/contacts-page'
import { ProfilePage } from '@/features/profile/profile-page'
import { useSession } from '@/lib/auth'

export function AppRoutes() {
  const { data: session, error, refetch } = useSession()
  const location = useLocation()

  if (session === undefined) {
    return (
      <div className="grid min-h-dvh place-content-center justify-items-center gap-4">
        <Logo />
        {error ? <Failure error={error} retry={() => void refetch()} /> : <span role="status" className="text-muted">Loading…</span>}
      </div>
    )
  }

  if (session === null) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="*" element={<Navigate to="/login" replace state={{ from: location.pathname }} />} />
      </Routes>
    )
  }

  const home = homeOf(session)
  // After sign-in go back to the page that was asked for.
  const from: unknown = location.state?.from
  const next = typeof from === 'string' && from !== '/' ? from : home

  return (
    <Routes>
      <Route path="/login" element={<Navigate to={next} replace />} />
      <Route path="/register" element={<Navigate to="/profile" replace />} />
      <Route element={<Shell session={session} />}>
        {session.kind === 'customer' ? (
          <>
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/profile/contacts" element={<ContactsPage />} />
          </>
        ) : (
          <Route index element={<Navigate to={home} replace />} />
        )}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
