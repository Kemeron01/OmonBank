import { QueryCache, QueryClient } from '@tanstack/react-query'
import { ApiError } from '@/lib/api'
import { sessionKey } from '@/lib/auth'

export function createQueryClient() {
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({
      // The session has ended: show the sign-in page.
      onError: (error) => {
        if (error instanceof ApiError && error.status === 401) client.setQueryData(sessionKey, null)
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 10_000,
        // Only a lost connection or a broken server is worth another try.
        retry: (count, error) => count < 2 && error instanceof ApiError && (error.status === 0 || error.status >= 500),
      },
    },
  })
  return client
}
