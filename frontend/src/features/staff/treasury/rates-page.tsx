import { IconCheck, IconChartLine, IconClockHour4, IconEdit, IconHistory, IconRefresh, IconX } from '@tabler/icons-react'
import { Link } from 'react-router'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Loaded } from '@/components/ui/state'
import { Status } from '@/components/ui/status'
import { Lead, Table } from '@/components/ui/table'
import { CurrencyMark } from '@/features/payments/rates-card'
import { PagedList } from '@/features/staff/list'
import { api } from '@/lib/api'
import { useAction, useApi } from '@/lib/data'
import { formatDateTime, formatRate } from '@/lib/format'
import type { Bank, Page as PageOf } from '@/types/bank'

type Rate = Bank['ExchangeRateForStaff']

const pair = { title: 'Currency', cell: (row: Bank['ExchangeRate']) => <Lead icon={<CurrencyMark currency={row.base_currency} />} title={row.base_currency} text={`for ${row.quote_currency}`} /> }
const buys = { title: 'Bank buys', right: true, cell: (row: Bank['ExchangeRate']) => formatRate(row.buy_rate) }
const sells = { title: 'Bank sells', right: true, cell: (row: Bank['ExchangeRate']) => formatRate(row.sell_rate) }
const source = { title: 'Source', cell: (row: Rate) => (row.is_override ? 'Manual rate' : 'Market feed') }

// rates page
export function RatesPage() {
  const current = useApi<Bank['ExchangeRate'][]>('/exchange-rates')
  const pending = useApi<PageOf<Rate>>('/staff/exchange-rates?status=pending&limit=100')
  const refresh = useAction(() => api<Rate[]>('/staff/exchange-rates/refresh', { method: 'POST' }), {
    success: (rates) => (rates.some((rate) => rate.status === 'pending') ? 'The rates are loaded. Unusual changes wait for approval.' : 'The new rates are published.'),
  })
  const decide = useAction(({ id, decision }: { id: string; decision: 'approved' | 'rejected' }) => api(`/staff/exchange-rates/${id}/decision`, { method: 'POST', body: { decision } }), {
    success: (_, { decision }) => (decision === 'approved' ? 'The rate is published.' : 'The rate is rejected.'),
  })

  return (
    <Page
      title="Exchange rates"
      text="Rates in UZS for one unit of currency."
      actions={
        <>
          <Button asChild variant="outline"><Link to="/staff/rates/new"><IconEdit />Enter a manual rate</Link></Button>
          <Button busy={refresh.isPending} onClick={() => refresh.mutate()}><IconRefresh />Load market rates</Button>
        </>
      }
    >
      {pending.data && pending.data.items.length > 0 && (
        <Card title="Waiting for approval" icon={IconClockHour4} tone="amber">
          <Table
            rows={pending.data.items}
            rowKey={(row) => row.rate_id}
            columns={[
              pair, buys, sells,
              { title: 'Reason', cell: (row) => (row.is_override ? 'Manual rate' : 'Change above 5%') },
              {
                title: '',
                right: true,
                cell: (row) => (
                  <span className="inline-flex gap-2">
                    <Button size="sm" variant="outline" disabled={decide.isPending} busy={decide.isPending && decide.variables.id === row.rate_id && decide.variables.decision === 'rejected'} onClick={() => decide.mutate({ id: row.rate_id, decision: 'rejected' })}><IconX />Reject</Button>
                    <Button size="sm" disabled={decide.isPending} busy={decide.isPending && decide.variables.id === row.rate_id && decide.variables.decision === 'approved'} onClick={() => decide.mutate({ id: row.rate_id, decision: 'approved' })}><IconCheck />Approve</Button>
                  </span>
                ),
              },
            ]}
          />
          <p className="border-t pt-4 text-[14px] text-muted">Only the Chief Financial Officer decides, and not about a rate that they entered.</p>
        </Card>
      )}
      <Card title="Published now" icon={IconChartLine}>
        <Loaded query={current}>{(list) => <Table rows={list} rowKey={(row) => row.base_currency} columns={[pair, buys, sells, { title: 'Valid from', cell: (row) => formatDateTime(row.valid_from) }]} />}</Loaded>
      </Card>
      <PagedList<Rate>
        path="/staff/exchange-rates"
        title="History"
        icon={IconHistory}
        empty="No rates yet."
        rowKey={(row) => row.rate_id}
        columns={[pair, buys, sells, source, { title: 'Valid from', cell: (row) => formatDateTime(row.valid_from) }, { title: 'Status', cell: (row) => <Status value={row.status} /> }]}
      />
    </Page>
  )
}
