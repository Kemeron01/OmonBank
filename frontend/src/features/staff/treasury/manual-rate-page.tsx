import { IconChartLine, IconEdit, IconSend, IconX } from '@tabler/icons-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Card, Columns, Facts } from '@/components/ui/card'
import { Actions, Field, Pair, SelectField } from '@/components/ui/field'
import { Note } from '@/components/ui/note'
import { api } from '@/lib/api'
import { useAction, useApi } from '@/lib/data'
import { formatRate, maskAmount } from '@/lib/format'
import type { Bank } from '@/types/bank'

const LOCAL = 'UZS'
const clean = (text: string) => text.replace(/[\s,]/g, '')
const isRate = (text: string) => /^\d{1,10}(\.\d{1,4})?$/.test(clean(text)) && Number(clean(text)) > 0

export function ManualRatePage() {
  const navigate = useNavigate()
  const currencies = useApi<Bank['Currency'][]>('/currencies')
  const current = useApi<Bank['ExchangeRate'][]>('/exchange-rates')
  const [currency, setCurrency] = useState('USD')
  const [buy, setBuy] = useState('')
  const [sell, setSell] = useState('')
  const now = current.data?.find((rate) => rate.base_currency === currency)
  const ready = isRate(buy) && isRate(sell)
  // The server compares the middle of the two rates in the same way.
  const change = now && ready ? ((Number(clean(buy)) + Number(clean(sell))) / (Number(now.buy_rate) + Number(now.sell_rate)) - 1) * 100 : null
  const send = useAction((body: Bank['RateOverrideCreate']) => api('/staff/exchange-rates/override', { method: 'POST', body }), { success: 'The rate waits for approval.', onDone: () => void navigate('/staff/rates') })

  return (
    <Page title="Manual rate" text="Use it when the market feed does not work." back="/staff/rates">
      <Columns
        side={
          <>
            <Card title="Compare" icon={IconChartLine}>
              <Facts rows={[['Bank buys now', now ? formatRate(now.buy_rate) : '—'], ['Bank sells now', now ? formatRate(now.sell_rate) : '—'], ['Change', change === null ? '—' : <span key="change" className={Math.abs(change) > 5 ? 'text-red' : 'text-green'}>{change > 0 ? '+' : ''}{change.toFixed(1)}%</span>]]} />
            </Card>
            <Note title="The CFO approves every manual rate">The selling rate cannot be lower than the buying rate.</Note>
          </>
        }
      >
        <Card title="New rate" icon={IconEdit}>
          <form className="flex flex-col gap-5" onSubmit={(event) => { event.preventDefault(); if (ready) send.mutate({ base_currency: currency, quote_currency: LOCAL, buy_rate: clean(buy), sell_rate: clean(sell) }) }}>
            <SelectField label="Currency" value={currency} onChange={setCurrency} choices={(currencies.data ?? []).filter((item) => item.currency_code !== LOCAL).map((item) => ({ value: item.currency_code, title: `${item.currency_code}, ${item.name}` }))} />
            <Pair>
              <Field label="Bank buys" required inputMode="decimal" mask={maskAmount} suffix={LOCAL} value={buy} onChange={setBuy} error={send.fields.buy_rate} />
              <Field label="Bank sells" required inputMode="decimal" mask={maskAmount} suffix={LOCAL} value={sell} onChange={setSell} error={send.fields.sell_rate} />
            </Pair>
            <Actions>
              <Button variant="outline" onClick={() => void navigate('/staff/rates')}><IconX />Cancel</Button>
              <Button type="submit" disabled={!ready} busy={send.isPending}><IconSend />Send for approval</Button>
            </Actions>
          </form>
        </Card>
      </Columns>
    </Page>
  )
}
