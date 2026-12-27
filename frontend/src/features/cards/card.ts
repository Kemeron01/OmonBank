import { api } from '@/lib/api'
import { useAction, useApi } from '@/lib/data'
import type { Bank } from '@/types/bank'

export const useCards = () => useApi<Bank['Card'][]>('/me/cards')

export const cardName = (card: Bank['Card']) => `${card.type === 'debit' ? 'Debit' : 'Credit'} •• ${card.masked_number.slice(-4)}`

const done: Record<Bank['CardStatusChange']['action'], string> = {
  activate: 'The card is active.',
  freeze: 'The card is frozen.',
  unfreeze: 'The card works again.',
  block: 'The card is blocked.',
}

/** Changes the status of a card. root is /me for a customer and /staff for the bank. */
export function useCardStatus(root: '/me' | '/staff', id: string, onDone?: () => void) {
  return useAction((change: Bank['CardStatusChange']) => api<Bank['Card']>(`${root}/cards/${id}/status`, { method: 'POST', body: change }), {
    success: (_, change) => done[change.action],
    onDone,
  })
}

export const limitNames: Record<Bank['LimitType'], [title: string, text: string]> = {
  daily: ['Per day', 'All payments with this card'],
  monthly: ['Per month', 'All payments with this card'],
  atm: ['ATM', 'Cash withdrawals'],
  online: ['Online payments', 'The largest sum of one payment'],
  international: ['International payments', 'The largest sum of one payment'],
}

export const limitOrder: Bank['LimitType'][] = ['daily', 'monthly', 'atm', 'online', 'international']
