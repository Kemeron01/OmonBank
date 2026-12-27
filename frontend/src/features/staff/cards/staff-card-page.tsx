import { IconAdjustmentsHorizontal, IconBan, IconCheck, IconLock, IconSnowflake } from '@tabler/icons-react'
import { useState } from 'react'
import { useParams } from 'react-router'
import { BankCard } from '@/components/bank-card'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Card, Columns, Facts } from '@/components/ui/card'
import { Confirm } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Note } from '@/components/ui/note'
import { Loaded } from '@/components/ui/state'
import { Status } from '@/components/ui/status'
import { limitNames, limitOrder, useCardStatus } from '@/features/cards/card'
import { useApi } from '@/lib/data'
import { formatAccount, formatAmount, formatDate, label } from '@/lib/format'
import type { Bank } from '@/types/bank'

export function StaffCardPage() {
  const { id } = useParams()
  const card = useApi<Bank['Card']>(`/staff/cards/${id}`)
  return <Page title={`Card No. ${id}`} text="Status and limits." back="/staff/card-requests"><Loaded query={card} lines={6}>{(data) => <CardView card={data} />}</Loaded></Page>
}

function CardView({ card }: { card: Bank['Card'] }) {
  const [reason, setReason] = useState('')
  const [blocking, setBlocking] = useState(false)
  const status = useCardStatus('/staff', card.card_id, () => { setReason(''); setBlocking(false) })
  const alive = card.status !== 'blocked' && card.status !== 'expired'
  const text = reason.trim()
  return (
    <Columns
      side={
        <>
          <Card>
            <BankCard card={card} className="max-w-none" />
            <Facts rows={[['Status', <Status key="status" value={card.status} />], ['Form', label(card.form)], ['Type', label(card.type)], ['Account', formatAccount(card.account_no)], ['Expires', formatDate(card.expiry_date).slice(3)]]} />
          </Card>
          <Note kind="warning" title="A blocked card stays blocked">A customer cannot unfreeze a card that the bank froze.</Note>
        </>
      }
    >
      <Card title="Limits" icon={IconAdjustmentsHorizontal}>
        {/* The API gives no currency here, so the sums are shown in the currency of the account. */}
        <Facts rows={limitOrder.map((type) => { const limit = card.limits.find((item) => item.limit_type === type); return [limitNames[type][0], !limit ? 'No limit' : limit.max_amount === 0 ? 'Switched off' : formatAmount(limit.max_amount, '')] })} />
      </Card>
      {alive && (
        <Card title="Change the status" icon={IconLock}>
          <Field label="Reason" maxLength={200} hint="Required for a block." value={reason} onChange={setReason} error={status.fields.reason} />
          <div className="flex flex-wrap gap-3">
            {card.status === 'active' && <Button variant="outline" busy={status.isPending} onClick={() => status.mutate({ action: 'freeze', reason: text })}><IconSnowflake />Freeze card</Button>}
            {card.status === 'frozen' && <Button busy={status.isPending} onClick={() => status.mutate({ action: 'unfreeze', reason: text })}><IconCheck />Unfreeze card</Button>}
            <Button variant="outline" disabled={!text} onClick={() => setBlocking(true)}><IconBan />Block card</Button>
          </div>
        </Card>
      )}
      <Confirm open={blocking} onClose={() => setBlocking(false)} title="Block this card?" text="A blocked card can never be active again." action="Block card" busy={status.isPending} onConfirm={() => status.mutate({ action: 'block', reason: text })} />
    </Columns>
  )
}
