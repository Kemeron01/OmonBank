import { IconBan, IconBellRinging, IconCheck, IconFileDescription, IconLock } from '@tabler/icons-react'
import { useState } from 'react'
import { useParams } from 'react-router'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Card, Columns, Facts, Item, List } from '@/components/ui/card'
import { Confirm } from '@/components/ui/dialog'
import { Note } from '@/components/ui/note'
import { Loaded } from '@/components/ui/state'
import { Status } from '@/components/ui/status'
import { Tile } from '@/components/ui/tile'
import { transactionLook } from '@/features/accounts/transaction-look'
import { ruleText, useRules } from '@/features/staff/monitoring/rule'
import { api } from '@/lib/api'
import { useAction, useApi } from '@/lib/data'
import { formatDateTime, formatMoney } from '@/lib/format'
import type { Bank } from '@/types/bank'

// case page
export function CasePage() {
  const { id } = useParams()
  const item = useApi<Bank['InvestigationCase']>(`/staff/investigation-cases/${id}`)
  return <Page title={`Investigation case No. ${id}`} text="Look at the operation and decide about the money." back="/staff/cases"><Loaded query={item} lines={6}>{(data) => <CaseView item={data} />}</Loaded></Page>
}

// case details
function CaseView({ item }: { item: Bank['InvestigationCase'] }) {
  const rules = useRules()
  const [asking, setAsking] = useState<'release' | 'block' | null>(null)
  const decide = useAction((decision: 'release' | 'block') => api(`/staff/investigation-cases/${item.case_id}/decision`, { method: 'POST', body: { decision } }), {
    success: (_, decision) => (decision === 'release' ? 'The money is released.' : 'The operation is blocked.'),
    onDone: () => setAsking(null),
  })
  const transactions = [...new Set(item.alerts.map((alert) => alert.transaction_id))]

  return (
    <Columns
      side={
        <>
          {item.status === 'open' && (
            <Card title="Decision" icon={IconCheck}>
              <p className="text-muted">Release sends the money. Block returns it to the available balance of the customer.</p>
              <Button full onClick={() => setAsking('release')}><IconCheck />Release the money</Button>
              <Button full variant="outline" onClick={() => setAsking('block')}><IconBan />Block the operation</Button>
            </Card>
          )}
          <Card title="Case" icon={IconFileDescription}>
            <Facts rows={[['Status', <Status key="status" value={item.status} />], ['Opened by', `Employee No. ${item.employee_id}`], ['Alerts', item.alerts.length], ['Decision', item.decision ? <Status key="decision" value={item.decision} /> : 'Not decided']]} />
          </Card>
          {item.status === 'open' && <Note title="The decision is final">The case is closed and the transaction gets its last status.</Note>}
        </>
      }
    >
      {transactions.map((id) => <HeldTransaction key={id} id={id} />)}
      <Card title="Alerts in this case" icon={IconBellRinging} tone="red">
        <List>
          {item.alerts.map((alert) => {
            const rule = rules.data?.find((row) => row.rule_id === alert.rule_id)
            return <Item key={alert.alert_id} lead={<Tile icon={IconBellRinging} tone="red" />} title={rule ? ruleText(rule) : `Rule No. ${alert.rule_id}`} text={`Transaction No. ${alert.transaction_id} • ${formatDateTime(alert.created_at)}`}><Status value={alert.alert_level} /></Item>
          })}
        </List>
      </Card>
      <Confirm
        open={asking !== null}
        onClose={() => setAsking(null)}
        title={asking === 'block' ? 'Block the operation?' : 'Release the money?'}
        text={asking === 'block' ? 'The customer gets the reserved money back. This cannot be changed later.' : 'The money goes to the receiver. This cannot be changed later.'}
        action={asking === 'block' ? 'Block' : 'Release'}
        busy={decide.isPending}
        onConfirm={() => asking && decide.mutate(asking)}
      />
    </Columns>
  )
}

// held transaction
function HeldTransaction({ id }: { id: string }) {
  const transaction = useApi<Bank['TransactionForStaff']>(`/staff/transactions/${id}`)
  return (
    <Card title="Transaction" icon={IconLock} tone="amber">
      <Loaded query={transaction} lines={2}>
        {(data) => {
          const look = transactionLook(data.type)
          return (
            <div>
              <Item lead={<Tile icon={look.icon} tone={look.tone} />} title={formatMoney(data.amount, data.currency_code)} text={`${data.type === 'inner' ? 'Inner transfer' : look.text} • No. ${id}`}><Status value={data.status} /></Item>
              <Facts rows={[['Description', data.description || '—'], ['Created', formatDateTime(data.created_at)], ...(data.payment_id ? [['Payment', `No. ${data.payment_id}`] as [string, string]] : []), ...(data.card_id ? [['Card', `No. ${data.card_id}`] as [string, string]] : [])]} />
            </div>
          )
        }}
      </Loaded>
    </Card>
  )
}
