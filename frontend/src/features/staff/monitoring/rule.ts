import { useApi } from '@/lib/data'
import { formatMoney } from '@/lib/format'
import type { Bank } from '@/types/bank'

export const useRules = () => useApi<Bank['MonitoringRule'][]>('/staff/monitoring-rules')

export const ruleNames: Record<Bank['MonitoringRule']['type'], string> = {
  amount: 'Amount of one operation',
  count: 'Number of operations',
}

/** The server counts operations of an account in the last 10 minutes. */
export function ruleText(rule: Pick<Bank['MonitoringRule'], 'type' | 'max_value'>) {
  return rule.type === 'amount' ? `Above ${formatMoney(rule.max_value, 'USD')}` : `More than ${rule.max_value} in 10 minutes`
}
