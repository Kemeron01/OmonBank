import { IconArrowDownLeft, IconArrowUpRight, IconBasket, IconCashBanknote, IconCoins, IconWorld, type Icon } from '@tabler/icons-react'
import type { Tone } from '@/components/ui/tones'
import type { Bank } from '@/types/bank'

type Kind = Bank['TransactionType']

const kinds: Record<Kind, [Icon, Tone, string]> = {
  inner: [IconArrowUpRight, 'violet', 'Transfer sent'],
  outer: [IconWorld, 'blue', 'To another bank'],
  card_payment: [IconBasket, 'amber', 'Card payment'],
  loan_payback: [IconCoins, 'blue', 'Loan repayment'],
  loan_disbursement: [IconCoins, 'green', 'Loan received'],
  deposit: [IconCashBanknote, 'green', 'Deposit'],
}

export const transactionTypes = Object.entries(kinds).map(([value, [, , title]]) => ({ value: value as Kind, title: value === 'inner' ? 'Transfers' : title }))

// transaction style
export function transactionLook(type: Kind, direction?: 'in' | 'out') {
  const [icon, tone, text] = kinds[type]
  if (type === 'inner' && direction === 'in') return { icon: IconArrowDownLeft, tone: 'green' as Tone, text: 'Transfer received' }
  return { icon, tone, text }
}
