import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { api, type ApiError } from '@/lib/api'
import { useAction, useOnceKey } from '@/lib/data'
import type { Bank } from '@/types/bank'

type QuoteRequest = Pick<Bank['PaymentRequest'], 'from_account_no' | 'to_account_no' | 'amount'>

// load quote
export function useQuote(request: QuoteRequest | null) {
  const text = request ? JSON.stringify(request) : ''
  const [settled, setSettled] = useState(text)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), 300)
    return () => clearTimeout(timer)
  }, [text])

  const quote = useQuery<Bank['PaymentQuote'], ApiError>({
    queryKey: ['/me/payments/quote', settled],
    queryFn: () => api<Bank['PaymentQuote']>('/me/payments/quote', { method: 'POST', body: JSON.parse(settled) }),
    enabled: settled !== '' && settled === text,
  })
  return settled === text && text ? quote : { ...quote, data: undefined, error: null }
}

// send payment
export function useSendPayment(onRefused: () => void) {
  const navigate = useNavigate()
  const once = useOnceKey()
  const send = useAction(
    (body: Bank['PaymentRequest']) => api<Bank['Payment']>('/me/payments', { method: 'POST', body, idempotencyKey: once.keyFor(body) }),
    {
      onDone: (payment) => {
        once.done()
        void navigate(`/transfers/${payment.payment_id}`, { replace: true })
      },
    },
  )
  return {
    ...send,
    submit: (body: Bank['PaymentRequest']) => send.mutate(body, { onError: (error) => Object.keys(error.fields).length > 0 && onRefused() }),
  }
}
