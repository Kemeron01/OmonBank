import { IconAlertTriangle, IconArrowLeft, IconBan, IconFileDescription, IconLock, IconShieldX, IconX } from '@tabler/icons-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { BankCard } from '@/components/bank-card'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Card, Columns } from '@/components/ui/card'
import { Actions, Field, Options, Switch } from '@/components/ui/field'
import { Note } from '@/components/ui/note'
import { Loaded } from '@/components/ui/state'
import { cardName } from '@/features/cards/card'
import { api } from '@/lib/api'
import type { Session } from '@/lib/auth'
import { useAction, useApi } from '@/lib/data'
import type { Bank } from '@/types/bank'

const reasons = [
  { value: 'Lost', title: 'Lost', text: 'I cannot find the card', icon: IconAlertTriangle },
  { value: 'Stolen', title: 'Stolen', text: 'Somebody took the card', icon: IconShieldX },
  { value: 'Damaged', title: 'Damaged', text: 'The card does not work', icon: IconX },
  { value: '', title: 'Another reason', text: 'Write it below', icon: IconFileDescription },
]

export function BlockCardPage({ session }: { session: Session }) {
  const { id } = useParams()
  const card = useApi<Bank['Card']>(`/me/cards/${id}`)
  return (
    <Page title={card.data ? `Block card ${cardName(card.data)}` : 'Block card'} back={`/cards/${id}`}>
      <Loaded query={card} lines={5}>{(data) => <BlockForm card={data} holder={session.display_name} />}</Loaded>
    </Page>
  )
}

function BlockForm({ card, holder }: { card: Bank['Card']; holder: string }) {
  const navigate = useNavigate()
  const [reason, setReason] = useState('Lost')
  const [comment, setComment] = useState('')
  const [replace, setReplace] = useState(true)

  const block = useAction(
    async () => {
      const text = [reason, comment.trim()].filter(Boolean).join(': ')
      await api(`/me/cards/${card.card_id}/status`, { method: 'POST', body: { action: 'block', reason: text } satisfies Bank['CardStatusChange'] })
      if (!replace) return 'The card is blocked.'
      try {
        await api('/me/card-requests', { method: 'POST', body: { type: 'replacement', account_no: card.account_no, card_type: card.type, form: card.form, replaces_card_id: card.card_id } satisfies Bank['CardRequestCreate'] })
        return 'The card is blocked. The request for a new one is sent.'
      } catch {
        // The card is already blocked, so this must not look like a failed block.
        return 'The card is blocked. Request a replacement on the page of the card.'
      }
    },
    { success: (message) => message, onDone: () => void navigate('/cards') },
  )

  return (
    <Columns
      side={
        <>
          <Card><BankCard card={card} holder={holder} className="max-w-none" /></Card>
          <Note kind="error" title="This cannot be undone">A blocked card can never be active again. To pause payments for a while, freeze the card.</Note>
        </>
      }
    >
      <Card title="Why are you blocking the card?" icon={IconLock}>
        <form className="flex flex-col gap-5" onSubmit={(event) => { event.preventDefault(); block.mutate() }}>
          <Options label="Reason" value={reason} onChange={setReason} options={reasons} />
          <Field label="Comment" maxLength={150} required={!reason} placeholder={reason ? 'Optional' : ''} value={comment} onChange={setComment} error={block.fields.reason} />
          <div className="flex items-center justify-between gap-4 rounded-xl bg-canvas p-4">
            <div><div className="font-semibold">Request a replacement at once</div><div className="text-[14px] text-muted">The same type and account, a new number</div></div>
            <Switch label="Request a replacement" checked={replace} onChange={setReplace} />
          </div>
          <Actions>
            <Button variant="outline" onClick={() => void navigate(`/cards/${card.card_id}`)}><IconArrowLeft />Keep the card</Button>
            <Button type="submit" disabled={block.isPending}><IconBan />Block card</Button>
          </Actions>
        </form>
      </Card>
    </Columns>
  )
}
