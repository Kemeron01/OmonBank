import { IconBellRinging, IconCheck, IconFileDescription, IconLock, IconPlus, type Icon } from '@tabler/icons-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Filter } from '@/components/ui/filter'
import { Status } from '@/components/ui/status'
import { Lead } from '@/components/ui/table'
import { Tile } from '@/components/ui/tile'
import type { Tone } from '@/components/ui/tones'
import { transactionLook } from '@/features/accounts/transaction-look'
import { PagedList } from '@/features/staff/list'
import { ruleText, useRules } from '@/features/staff/monitoring/rule'
import { OpenLink } from '@/features/staff/open-link'
import { api } from '@/lib/api'
import { useAction, useApi } from '@/lib/data'
import { formatDateTime, formatMoney } from '@/lib/format'
import type { Bank, Page as PageOf } from '@/types/bank'

type Choice = 'new' | 'all' | Bank['AlertLevel']

// alerts page
export function AlertsPage() {
  const navigate = useNavigate()
  const [choice, setChoice] = useState<Choice>('new')
  const [chosen, setChosen] = useState<string[]>([])
  const rules = useRules()
  const open = useAction((alert_ids: string[]) => api<Bank['InvestigationCase']>('/staff/investigation-cases', { method: 'POST', body: { alert_ids } }), { success: 'The case is open.', onDone: (item) => void navigate(`/staff/cases/${item.case_id}`) })

  return (
    <Page
      title="Fraud alerts"
      text="Operations that broke a monitoring rule."
      actions={<Button disabled={chosen.length === 0} busy={open.isPending} onClick={() => open.mutate(chosen)}><IconPlus />Open a case{chosen.length > 0 && ` (${chosen.length})`}</Button>}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <Count icon={IconBellRinging} tone="red" name="Without a case" path="/staff/fraud-alerts?has_case=false&limit=1" />
        <Count icon={IconLock} tone="amber" name="Transactions on hold" path="/staff/transactions?status=held&limit=1" />
        <Count icon={IconFileDescription} tone="blue" name="Open cases" path="/staff/investigation-cases?status=open&limit=1" />
      </div>
      <Filter value={choice} onChange={(next) => { setChoice(next); setChosen([]) }} options={[{ value: 'new', title: 'Without a case' }, { value: 'high', title: 'High' }, { value: 'medium', title: 'Medium' }, { value: 'low', title: 'Low' }, { value: 'all', title: 'All' }]} />
      <PagedList<Bank['FraudAlert']>
        path="/staff/fraud-alerts"
        filters={choice === 'new' ? { has_case: false } : { alert_level: choice === 'all' ? '' : choice }}
        icon={IconBellRinging}
        empty="There are no alerts here."
        rowKey={(row) => row.alert_id}
        columns={[
          { title: 'Transaction', cell: (row) => <AlertLead id={row.transaction_id} /> },
          { title: 'Rule', cell: (row) => { const rule = rules.data?.find((item) => item.rule_id === row.rule_id); return rule ? ruleText(rule) : `Rule No. ${row.rule_id}` } },
          { title: 'Level', cell: (row) => <Status value={row.alert_level} /> },
          { title: 'Created', cell: (row) => formatDateTime(row.created_at) },
          {
            title: '',
            right: true,
            cell: (row) => {
              if (row.case_id) return <OpenLink to={`/staff/cases/${row.case_id}`} title={`Case No. ${row.case_id}`} />
              const on = chosen.includes(row.alert_id)
              return <Button size="sm" variant={on ? 'soft' : 'outline'} aria-pressed={on} onClick={() => setChosen(on ? chosen.filter((id) => id !== row.alert_id) : [...chosen, row.alert_id])}>{on && <IconCheck />}{on ? 'Selected' : 'Select'}</Button>
            },
          },
        ]}
      />
    </Page>
  )
}

// alert cell
export function AlertLead({ id }: { id: string }) {
  const { data } = useApi<Bank['TransactionForStaff']>(`/staff/transactions/${id}`)
  const look = data && transactionLook(data.type)
  return <Lead icon={<Tile icon={look?.icon ?? IconBellRinging} tone="red" />} title={data ? formatMoney(data.amount, data.currency_code) : '…'} text={`${data ? data.description || look!.text : 'Transaction'} • No. ${id}`} />
}

// show count
function Count({ icon, tone, name, path }: { icon: Icon; tone: Tone; name: string; path: string }) {
  const { data } = useApi<PageOf<unknown>>(path)
  return (
    <div className="flex items-center gap-3.5 rounded-2xl border bg-white p-5">
      <Tile icon={icon} tone={tone} />
      <div><div className="text-[13px] leading-[18px] font-medium text-muted">{name}</div><div className="text-xl font-bold">{data?.total ?? '…'}</div></div>
    </div>
  )
}
