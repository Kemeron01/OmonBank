import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import { toast } from 'sonner'
import { api, ApiError } from '@/lib/api'

/** Loads data. The path is also the cache key. null means "do not load yet". "refresh" gives the time to the next loading. */
export function useApi<T>(path: string | null, { refresh }: { refresh?: (data?: T) => number | false } = {}) {
  return useQuery<T, ApiError>({
    queryKey: [path],
    queryFn: () => api<T>(path!),
    enabled: path !== null,
    refetchInterval: refresh && ((query) => refresh(query.state.data)),
  })
}

interface ActionOptions<Input, Result> {
  success?: string | ((result: Result, input: Input) => string)
  onDone?: (result: Result, input: Input) => void
}

/**
 * Changes data. After success everything on the screen is loaded again, because
 * one payment changes balances, transactions and limits at once.
 */
export function useAction<Input = void, Result = unknown>(
  run: (input: Input) => Promise<Result>,
  { success, onDone }: ActionOptions<Input, Result> = {},
) {
  const client = useQueryClient()
  const action = useMutation<Result, ApiError, Input>({
    mutationFn: run,
    onSuccess: (result, input) => {
      if (success) toast.success(typeof success === 'string' ? success : success(result, input))
      void client.invalidateQueries()
      onDone?.(result, input)
    },
    onError: (error) => {
      if (Object.keys(error.fields).length === 0) toast.error(error.message)
    },
  })
  return { ...action, fields: action.error?.fields ?? {} }
}

/**
 * Gives an Idempotency-Key for a money request. The same request keeps its key
 * until it succeeds, so a repeated click after a lost connection pays only once.
 */
export function useOnceKey() {
  const last = useRef({ body: '', key: '' })
  return {
    keyFor(body: unknown) {
      const text = JSON.stringify(body)
      if (last.current.body !== text) last.current = { body: text, key: crypto.randomUUID() }
      return last.current.key
    },
    done() {
      last.current = { body: '', key: '' }
    },
  }
}
