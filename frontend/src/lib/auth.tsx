import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, type ReactNode } from 'react'
import { ApiError, apiFetch } from '@/lib/api'
import { AuthContext } from '@/lib/useAuth'
import type { Session } from '@/types/bank'

async function fetchSession(): Promise<Session | null> {
  try {
    return await apiFetch<Session>('/auth/session')
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return null
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const sessionQ = useQuery({
    queryKey: ['auth-session'],
    queryFn: fetchSession,
    staleTime: 60_000,
    retry: false,
  })

  const refresh = useCallback(async () => {
    const data = await fetchSession()
    qc.setQueryData(['auth-session'], data)
    return data
  }, [qc])

  const login = useCallback(
    async (email: string, password: string) => {
      const s = await apiFetch<Session>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      })
      qc.setQueryData(['auth-session'], s)
      return s
    },
    [qc]
  )

  const register = useCallback(
    async (payload: Record<string, unknown>) => {
      const s = await apiFetch<Session>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      qc.setQueryData(['auth-session'], s)
      return s
    },
    [qc]
  )

  const logout = useCallback(async () => {
    try {
      await apiFetch<void>('/auth/logout', { method: 'POST' })
    } finally {
      qc.clear()
      qc.setQueryData(['auth-session'], null)
    }
  }, [qc])

  return (
    <AuthContext.Provider
      value={{
        session: sessionQ.data ?? null,
        loading: sessionQ.isPending,
        refresh,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
