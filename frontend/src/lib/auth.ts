import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, ApiError } from '@/lib/api'
import type { Bank } from '@/types/bank'

export type Session = Bank['Session']
export const sessionKey = ['/auth/session']

/** Who is signed in. data is null when nobody is. */
export function useSession() {
  return useQuery<Session | null, ApiError>({
    queryKey: sessionKey,
    queryFn: async () => {
      try {
        return await api<Session>('/auth/session')
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null
        throw error
      }
    },
  })
}

/** Resolves to false if the server did not close the session. */
export function useSignOut() {
  const client = useQueryClient()
  return async () => {
    try {
      await api('/auth/logout', { method: 'POST' })
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) {
        toast.error('You are still signed in. Try again.')
        return false
      }
    }
    // The next person on this computer must not see the old data.
    toast.dismiss()
    client.clear()
    client.setQueryData(sessionKey, null)
    return true
  }
}
