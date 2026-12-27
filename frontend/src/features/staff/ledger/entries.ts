import type { Bank } from '@/types/bank'

// ISO 4217 numbers. An internal account of the bank is 5 digits of the purpose,
// then the currency: 17101 840 000000000001.
const currencies: Record<string, string> = { '860': 'UZS', '840': 'USD', '978': 'EUR', '643': 'RUB' }

const isCustomer = (no: string) => no.startsWith('20208')

/**
 * Adds the currency to ledger entries. Every move of money is a pair of entries,
 * debit and credit, in one currency. An exchange has two pairs in two currencies.
 */
export function entriesWithCurrency({ ledger_entries: entries, currency_code }: Pick<Bank['TransactionForStaff'], 'ledger_entries' | 'currency_code'>) {
  return entries.map((entry, index) => {
    const pair = entries.slice(index - (index % 2), index - (index % 2) + 2)
    const internal = pair.find((item) => !isCustomer(item.account_no))
    return { ...entry, currency: (internal && currencies[internal.account_no.slice(5, 8)]) ?? currency_code }
  })
}
