import { IconCurrencyDollar, IconCurrencyEuro, IconCurrencyRubel, IconWallet, type Icon } from '@tabler/icons-react'
import type { Choice } from '@/components/ui/field'
import type { Tone } from '@/components/ui/tones'
import { useApi } from '@/lib/data'
import { formatMoney, label, shortAccount } from '@/lib/format'
import type { Bank } from '@/types/bank'

// load accounts
export const useAccounts = () => useApi<Bank['Account'][]>('/me/accounts')

const looks: Record<string, [Icon, Tone]> = {
  UZS: [IconWallet, 'blue'],
  USD: [IconCurrencyDollar, 'green'],
  EUR: [IconCurrencyEuro, 'violet'],
  RUB: [IconCurrencyRubel, 'amber'],
}

// currency style
export function currencyLook(currency: string): { icon: Icon; tone: Tone } {
  const [icon, tone] = looks[currency] ?? [IconWallet, 'gray']
  return { icon, tone }
}

// account name
export function accountName(account: Bank['Account']) {
  return `${account.currency_code} account ${shortAccount(account.account_no)}`
}

// account choice
export function accountChoice(account: Bank['Account']): Choice {
  return {
    value: account.account_no,
    title: accountName(account),
    text: `${label(account.type)} • Available ${formatMoney(account.available_balance, account.currency_code)}`,
    icon: currencyLook(account.currency_code).icon,
  }
}
