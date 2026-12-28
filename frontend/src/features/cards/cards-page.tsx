import { IconCheck, IconCreditCard, IconFileDescription, IconPlus } from '@tabler/icons-react'
import { Link } from 'react-router'
import { BankCard } from '@/components/bank-card'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Card, Columns, Item, List } from '@/components/ui/card'
import { Note } from '@/components/ui/note'
import { Empty, Loaded } from '@/components/ui/state'
import { Status } from '@/components/ui/status'
import { Lead, Table } from '@/components/ui/table'
import { Tile } from '@/components/ui/tile'
import { cardName, useCards, useCardStatus } from '@/features/cards/card'
import type { Session } from '@/lib/auth'
import { useApi } from '@/lib/data'
import { formatDate, formatDateTime, label, shortAccount } from '@/lib/format'
import type { Bank } from '@/types/bank'

// cards page
export function CardsPage({ session }: { session: Session }) {
  const cards = useCards()
  const requests = useApi<Bank['CardRequest'][]>('/me/card-requests')
  const first = cards.data?.find((card) => card.status === 'active')
  const fresh = cards.data?.find((card) => card.status === 'inactive')
  const blocked = cards.data?.some((card) => card.status === 'blocked')

  return (
    <Page title="Cards" actions={<Button asChild><Link to="/cards/new"><IconPlus />Request a card</Link></Button>}>
      <Columns
        side={
          <>
            {first && <Card title="My card" icon={IconCreditCard}><BankCard card={first} holder={session.display_name} className="max-w-none" /></Card>}
            {fresh && <Note title="A new card is ready" icon={IconCreditCard}>Activate the card •• {fresh.masked_number.slice(-4)} to start using it.</Note>}
            {blocked && <Note kind="warning" title="A blocked card stays blocked">Request a replacement to get a new card for the same account.</Note>}
          </>
        }
      >
        <Card title="My cards" icon={IconCreditCard}>
          <Loaded query={cards}>
            {(list) =>
              list.length === 0 ? (
                <Empty icon={IconCreditCard} title="No cards yet" text="Request a card. It appears here after the bank approves the request.">
                  <Button asChild><Link to="/cards/new"><IconPlus />Request a card</Link></Button>
                </Empty>
              ) : (
                <List>{list.map((card) => <CardRow key={card.card_id} card={card} />)}</List>
              )
            }
          </Loaded>
        </Card>
        {requests.data && requests.data.length > 0 && (
          <Card title="Card requests" icon={IconFileDescription}>
            <Table
              rows={requests.data}
              rowKey={(row) => row.request_id}
              columns={[
                { title: 'Request', cell: (row) => <Lead icon={<Tile icon={IconCreditCard} />} title={`${label(row.card_type)}, ${row.form}`} text={row.type === 'replacement' ? 'Replacement' : 'New card'} /> },
                { title: 'Account', cell: (row) => shortAccount(row.account_no) },
                { title: 'Sent', cell: (row) => formatDateTime(row.requested_at) },
                { title: 'Status', cell: (row) => <Status value={row.status} /> },
              ]}
            />
          </Card>
        )}
      </Columns>
    </Page>
  )
}

// card row
function CardRow({ card }: { card: Bank['Card'] }) {
  const status = useCardStatus('/me', card.card_id)
  const dead = card.status === 'blocked' || card.status === 'expired'
  return (
    <Item lead={<Tile icon={IconCreditCard} tone={dead ? 'red' : 'blue'} />} title={cardName(card)} text={`${label(card.form)} • Account ${shortAccount(card.account_no)} • Expires ${formatDate(card.expiry_date).slice(3)}`}>
      <Status value={card.status} />
      {card.status === 'inactive' && <Button size="sm" busy={status.isPending} onClick={() => status.mutate({ action: 'activate' })}><IconCheck />Activate</Button>}
      <Button asChild variant="link"><Link to={`/cards/${card.card_id}`}>Open</Link></Button>
    </Item>
  )
}
