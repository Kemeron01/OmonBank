import { IconBasket, IconCheck, IconCreditCard, IconFileDescription, IconLock, IconWorld, IconX } from '@tabler/icons-react'
import { useState } from 'react'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Card, Columns, Facts, Item, List } from '@/components/ui/card'
import { Field, Options } from '@/components/ui/field'
import { Note } from '@/components/ui/note'
import { Status } from '@/components/ui/status'
import { Tile } from '@/components/ui/tile'
import { OpenLink } from '@/features/staff/open-link'
import { api } from '@/lib/api'
import { useAction } from '@/lib/data'
import { formatMoney, maskAmount, parseMoney } from '@/lib/format'
import type { Bank } from '@/types/bank'

// test payment
export function TestPaymentPage() {
  const [card, setCard] = useState('')
  const [shop, setShop] = useState('Korzinka')
  const [text, setText] = useState('')
  const [place, setPlace] = useState<'shop' | 'online'>('shop')
  const amount = parseMoney(text)
  const pay = useAction(() => api<Bank['TransactionForStaff']>('/staff/simulator/card-payments', { method: 'POST', body: { card_id: card.trim(), amount, shop: shop.trim(), is_online: place === 'online' } }))

  return (
    <Page title="Test card payment" text="Shows how a payment in a shop works. For the demonstration only.">
      <Columns
        side={
          <Card title="Possible results" icon={IconFileDescription}>
            <List>
              <Item lead={<Tile icon={IconCheck} tone="green" />} title="Completed" text="The money leaves the account" />
              <Item lead={<Tile icon={IconLock} tone="amber" />} title="On hold" text="A monitoring rule stopped it" />
              <Item lead={<Tile icon={IconX} tone="red" />} title="Refused" text="The limit, balance or card status" />
            </List>
          </Card>
        }
      >
        <Card title="Payment" icon={IconCreditCard}>
          <form className="flex flex-col gap-5" onSubmit={(event) => { event.preventDefault(); if (amount) pay.mutate() }}>
            <Field label="Card No." required inputMode="numeric" pattern="\d+" icon={IconCreditCard} hint="The number of the card in the bank, see an approved card request." value={card} onChange={setCard} error={pay.fields.card_id} />
            <Field label="Shop" required maxLength={100} icon={IconBasket} value={shop} onChange={setShop} error={pay.fields.shop} />
            <Field label="Amount" required inputMode="decimal" mask={maskAmount} placeholder="0.00" hint="In the currency of the account." value={text} onChange={setText} error={pay.fields.amount} />
            <Options label="Where" value={place} onChange={setPlace} options={[{ value: 'shop', title: 'In a shop', text: 'Daily and monthly limits', icon: IconBasket }, { value: 'online', title: 'Online', text: 'Also the online limit', icon: IconWorld }]} />
            <Button type="submit" disabled={!amount} busy={pay.isPending}><IconCheck />Pay</Button>
          </form>
        </Card>
        {pay.error && Object.keys(pay.error.fields).length === 0 && <Note kind="error" title="Refused">{pay.error.status === 404 ? 'There is no such card.' : pay.error.message}</Note>}
        {pay.data && (
          <Card key={pay.data.transaction_id} title="Result" icon={IconCheck} tone="green" className="animate-in duration-300 ease-out fade-in-0 slide-in-from-bottom-2">
            <Facts rows={[['Amount', formatMoney(pay.data.amount, pay.data.currency_code)], ['Shop', pay.data.description], ['Status', <Status key="status" value={pay.data.status} />], ['Transaction', <OpenLink key="open" to={`/staff/transactions/${pay.data.transaction_id}`} title={`No. ${pay.data.transaction_id}`} />]]} />
          </Card>
        )}
      </Columns>
    </Page>
  )
}
