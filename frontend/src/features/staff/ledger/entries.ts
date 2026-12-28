import type { Bank } from '@/types/bank'

const currencies: Record<string, string> = { '860': 'UZS', '840': 'USD', '978': 'EUR', '643': 'RUB' }

// check customer
const isCustomer = (no: string) => no.startsWith('20208')

// entry currency
export function entriesWithCurrency({ ledger_entries: entries, currency_code }: Pick<Bank['TransactionForStaff'], 'ledger_entries' | 'currency_code'>) {
  return entries.map((entry, index) => {
    const pair = entries.slice(index - (index % 2), index - (index % 2) + 2)
    const internal = pair.find((item) => !isCustomer(item.account_no))
    return { ...entry, currency: (internal && currencies[internal.account_no.slice(5, 8)]) ?? currency_code }
  })
}
