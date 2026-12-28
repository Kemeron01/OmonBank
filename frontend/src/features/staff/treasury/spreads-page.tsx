import { IconCheck, IconPercentage, IconPlus } from '@tabler/icons-react'
import { useState } from 'react'
import { DateField } from '@/components/ui/date-field'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Card, Columns } from '@/components/ui/card'
import { Field, Pair } from '@/components/ui/field'
import { Note } from '@/components/ui/note'
import { Loaded } from '@/components/ui/state'
import { Status } from '@/components/ui/status'
import { Table } from '@/components/ui/table'
import { spreadStates } from '@/features/staff/treasury/spread'
import { api } from '@/lib/api'
import { useAction, useApi } from '@/lib/data'
import { formatDateTime, formatPercent, today } from '@/lib/format'
import type { Bank } from '@/types/bank'

// spreads page
export function SpreadsPage() {
  const spreads = useApi<Bank['Spread'][]>('/staff/spreads')
  return (
    <Page title="Spreads" text="The difference between the market rate and the rate of the bank.">
      <Columns side={<><AddSpread /><Note title="Works for the next loaded rates">Rates that are already published do not change.</Note></>}>
        <Card title="Spreads" icon={IconPercentage}>
          <Loaded query={spreads}>
            {(list) => {
              const states = spreadStates(list, new Date())
              return (
                <Table
                  rows={list}
                  rowKey={(row) => row.spread_id}
                  columns={[
                    { title: 'Valid from', cell: (row) => <span className="text-[15px] font-semibold text-ink">{formatDateTime(row.valid_from)}</span> },
                    { title: 'Buy', right: true, cell: (row) => formatPercent(row.buy_spread) },
                    { title: 'Sell', right: true, cell: (row) => formatPercent(row.sell_spread) },
                    { title: 'Status', cell: (row) => { const state = states[row.spread_id]; return state === 'now' ? <Status value="active" text="In use" /> : state === 'planned' ? <Status value="upcoming" text="Planned" /> : <Status value="closed" text="Old" /> } },
                  ]}
                />
              )
            }}
          </Loaded>
        </Card>
      </Columns>
    </Page>
  )
}

// mask time
const maskTime = (text: string) => text.replace(/\D/g, '').slice(0, 4).replace(/^(\d{2})(?=\d)/, '$1:')

// add spread
function AddSpread() {
  const [buy, setBuy] = useState('')
  const [sell, setSell] = useState('')
  const [from, setFrom] = useState('')
  const [time, setTime] = useState('')
  const save = useAction(
    () => api('/staff/spreads', { method: 'POST', body: { buy_spread: buy.trim(), sell_spread: sell.trim(), valid_from: (from ? new Date(`${from}T${time || '00:00'}`) : new Date()).toISOString().replace(/\.\d+Z$/, 'Z') } satisfies Bank['SpreadCreate'] }),
    { success: 'The spread is saved.', onDone: () => { setBuy(''); setSell(''); setFrom(''); setTime('') } },
  )
  return (
    <Card title="New spread" icon={IconPlus}>
      <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); save.mutate() }}>
        <Pair>
          <Field label="Buy" required inputMode="decimal" pattern="\d{1,2}(\.\d{1,4})?" suffix="%" value={buy} onChange={setBuy} error={save.fields.buy_spread} />
          <Field label="Sell" required inputMode="decimal" pattern="\d{1,2}(\.\d{1,4})?" suffix="%" value={sell} onChange={setSell} error={save.fields.sell_spread} />
        </Pair>
        <Pair>
          <DateField label="Valid from" min={today()} hint="Leave it empty to start now." value={from} onChange={setFrom} error={save.fields.valid_from} />
          <Field label="Time" disabled={!from} inputMode="numeric" placeholder="00:00" pattern="([01]\d|2[0-3]):[0-5]\d" mask={maskTime} value={time} onChange={setTime} />
        </Pair>
        <Button type="submit" full busy={save.isPending}><IconCheck />Save spread</Button>
      </form>
    </Card>
  )
}
