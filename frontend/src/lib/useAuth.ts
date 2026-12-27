import { createContext, useContext } from 'react'
import type { Session } from '@/types/bank'

export interface AuthContextValue {
  session: Session | null
  loading: boolean
  refresh: () => Promise<Session | null>
  login: (email: string, password: string) => Promise<Session>
  register: (payload: Record<string, unknown>) => Promise<Session>
  logout: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
