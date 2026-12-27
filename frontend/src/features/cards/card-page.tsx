import { IconAdjustmentsHorizontal, IconBan, IconCheck, IconCreditCardRefund, IconHistory, IconSnowflake } from '@tabler/icons-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { BankCard } from '@/components/bank-card'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Card, Columns, Facts, Item, List } from '@/components/ui/card'
import { Field, Switch } from '@/components/ui/field'
import { Note } from '@/components/ui/note'
import { Loaded } from '@/components/ui/state'
import { Status } from '@/components/ui/status'
import { useAccounts } from '@/features/accounts/account'
import { cardName, limitNames, limitOrder, useCardStatus } from '@/features/cards/card'
import { api } from '@/lib/api'
import type { Session } from '@/lib/auth'
import { useAction, useApi } from '@/lib/data'
import { formatAmount, formatDate, formatDateTime, label, maskAmount, parseMoney, shortAccount } from '@/lib/format'
import type { Bank } from '@/types/bank'

export function CardPage({ session }: { session: Session }) {
  const { id } = useParams()
  const card = useApi<Bank['Card']>(`/me/cards/${id}`)
  return (
    <Page title={card.data ? cardName(card.data) : 'Card'} back="/cards">
      <Loaded query={card} lines={6}>{(data) => <CardDetails card={data} holder={session.display_name} />}</Loaded>
    </Page>
  )
}

function CardDetails({ card, holder }: { card: Bank['Card']; holder: string }) {
  const history = useApi<Bank['CardStatusRecord'][]>(`/me/cards/${card.card_id}/status-history`)
  const accounts = useAccounts()
  const currency = accounts.data?.find((account) => account.account_no === card.account_no)?.currency_code
  const status = useCardStatus('/me', card.card_id)
  const alive = card.status !== 'blocked' && card.status !== 'expired'

  return (
    <Columns
      side={
        <>
          <Card>
            <BankCard card={card} holder={holder} className="max-w-none" />
            <Facts rows={[['Status', <Status key="status" value={card.status} />], ['Form', label(card.form)], ['Account', shortAccount(card.account_no)], ['Expires', formatDate(card.expiry_date).slice(3)]]} />
            {card.status === 'inactive' && <Button full busy={status.isPending} onClick={() => status.mutate({ action: 'activate' })}><IconCheck />Activate card</Button>}
            {card.status === 'active' && <Button full variant="outline" busy={status.isPending} onClick={() => status.mutate({ action: 'freeze' })}><IconSnowflake />Freeze card</Button>}
            {card.status === 'frozen' && <Button full busy={status.isPending} onClick={() => status.mutate({ action: 'unfreeze' })}><IconCheck />Unfreeze card</Button>}
            {alive ? <Button asChild full variant="outline"><Link to={`/cards/${card.card_id}/block`}><IconBan />Block card</Link></Button> : <Replacement card={card} />}
          </Card>
          <Card title="Status history" icon={IconHistory}>
            <Loaded query={history} lines={2}>
              {(list) => (
                <List>
                  {list.toReversed().map((record) => (
                    <Item key={record.changed_at + record.status} title={label(record.status)} text={record.reason || undefined}>
                      <span className="text-[13px] text-muted">{formatDateTime(record.changed_at)}</span>
                    </Item>
                  ))}
                </List>
              )}
            </Loaded>
          </Card>
        </>
      }
    >
      {card.status === 'frozen' && <Note kind="warning" title="Card frozen">New card payments are paused. Transfers from your account still work.</Note>}
      {alive && currency && <Limits card={card} currency={currency} />}
      {!alive && <Note kind="error" title={card.status === 'blocked' ? 'This card is blocked for ever' : 'This card has expired'}>Request a replacement to get a new card for the same account.</Note>}
    </Columns>
  )
}

function Replacement({ card }: { card: Bank['Card'] }) {
  const request = useAction(
    () => api('/me/card-requests', { method: 'POST', body: { type: 'replacement', account_no: card.account_no, card_type: card.type, form: card.form, replaces_card_id: card.card_id } satisfies Bank['CardRequestCreate'] }),
    { success: 'The request for a new card is sent.' },
  )
  return <Button full disabled={request.isSuccess} busy={request.isPending} onClick={() => request.mutate()}><IconCreditCardRefund />Request a replacement</Button>
}

function Limits({ card, currency }: { card: Bank['Card']; currency: string }) {
  return (
    <Card title="Limits" icon={IconAdjustmentsHorizontal}>
      <List>
        {limitOrder.map((type) => {
          const limit = card.limits.find((item) => item.limit_type === type)
          return <LimitRow key={`${type}-${limit?.max_amount}`} cardId={card.card_id} type={type} max={limit?.max_amount} currency={currency} />
        })}
      </List>
    </Card>
  )
}

/** Online and international payments can also be switched off: their limit is 0 then. */
function LimitRow({ cardId, type, max, currency }: { cardId: string; type: Bank['LimitType']; max?: number; currency: string }) {
  const [title, text] = limitNames[type]
  const hasSwitch = type === 'online' || type === 'international'
  const [on, setOn] = useState(max !== 0)
  const [value, setValue] = useState(max ? formatAmount(max, currency) : '')
  const amount = parseMoney(value)
  const save = useAction((max_amount: number) => api(`/me/cards/${cardId}/limits/${type}`, { method: 'PUT', body: { max_amount } }), { success: `${title}: the limit is saved.` })
  const changed = amount !== null && amount > 0 && amount !== max

  return (
    <Item title={title} text={on ? text : 'Switched off'}>
      {on && (
        <form className="flex w-full animate-in items-end gap-2 duration-200 ease-out fade-in-0 sm:w-auto" onSubmit={(event) => { event.preventDefault(); if (changed) save.mutate(amount) }}>
          <div className="min-w-0 flex-1 sm:w-[210px] [&_label]:sr-only"><Field label={`${title}, limit`} inputMode="decimal" mask={maskAmount} placeholder="No limit" suffix={currency} value={value} onChange={setValue} error={save.fields.max_amount} /></div>
          <Button type="submit" variant="soft" className="h-[54px] px-4" aria-label={`Save the limit: ${title}`} disabled={!changed} busy={save.isPending}><IconCheck /></Button>
        </form>
      )}
      {hasSwitch && (
        <Switch
          label={title}
          checked={on}
          onChange={(next) => {
            setOn(next)
            if (!next && max !== 0) save.mutate(0, { onError: () => setOn(true) })
          }}
        />
      )}
    </Item>
  )
}
