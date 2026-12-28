import { Lead } from '@/components/ui/table'
import { Tile } from '@/components/ui/tile'
import { transactionLook } from '@/features/accounts/transaction-look'
import type { Bank } from '@/types/bank'

// transaction cell
export function TransactionLead({ row }: { row: Bank['TransactionForStaff'] }) {
  const { icon, tone, text } = transactionLook(row.type)
  const kind = row.type === 'inner' ? 'Inner transfer' : text
  return <Lead icon={<Tile icon={icon} tone={tone} />} title={row.description || kind} text={`${kind} • No. ${row.transaction_id}`} />
}
