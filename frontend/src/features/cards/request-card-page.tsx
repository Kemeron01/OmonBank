import { IconArrowRight, IconCheck, IconCoins, IconCreditCard, IconDeviceMobile, IconFileDescription, IconSend, IconWallet, IconX } from '@tabler/icons-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Card, Columns, Item, List } from '@/components/ui/card'
import { Actions, Options, SelectField } from '@/components/ui/field'
import { Empty, Loaded } from '@/components/ui/state'
import { Tile } from '@/components/ui/tile'
import { accountChoice, useAccounts } from '@/features/accounts/account'
import { api } from '@/lib/api'
import { useAction } from '@/lib/data'
import type { Bank } from '@/types/bank'

// request card
export function RequestCardPage() {
  const accounts = useAccounts()
  return (
    <Page title="Request a card" back="/cards">
      <Columns
        side={
          <Card title="What happens next" icon={IconArrowRight}>
            <List>
              <Item lead={<Tile icon={IconFileDescription} tone="gray" />} title="The bank checks the request" text="Cards Operations" />
              <Item lead={<Tile icon={IconCreditCard} tone="gray" />} title="The card is issued" text="Its status is inactive" />
              <Item lead={<Tile icon={IconCheck} tone="gray" />} title="You activate it" text="Then it is ready to use" />
            </List>
          </Card>
        }
      >
        <Loaded query={accounts}>
          {(list) => {
            const active = list.filter((account) => account.status === 'active')
            return active.length > 0 ? <RequestForm accounts={active} /> : (
              <Card>
                <Empty icon={IconWallet} title="No active account" text="A card needs an account.">
                  <Button asChild><Link to="/accounts/new">Open an account</Link></Button>
                </Empty>
              </Card>
            )
          }}
        </Loaded>
      </Columns>
    </Page>
  )
}

// request form
function RequestForm({ accounts }: { accounts: Bank['Account'][] }) {
  const navigate = useNavigate()
  const [form, setForm] = useState<Bank['CardForm']>('physical')
  const [type, setType] = useState<Bank['CardType']>('debit')
  const [account, setAccount] = useState(accounts[0].account_no)
  const send = useAction((body: Bank['CardRequestCreate']) => api('/me/card-requests', { method: 'POST', body }), { success: 'The request is sent.', onDone: () => void navigate('/cards') })

  return (
    <Card title="Card details" icon={IconCreditCard}>
      <form className="flex flex-col gap-5" onSubmit={(event) => { event.preventDefault(); send.mutate({ type: 'new', account_no: account, card_type: type, form }) }}>
        <Options label="Form" value={form} onChange={setForm} options={[{ value: 'physical', title: 'Physical', text: 'Plastic card for shops and ATMs', icon: IconCreditCard }, { value: 'virtual', title: 'Virtual', text: 'For online payments', icon: IconDeviceMobile }]} />
        <Options label="Type" value={type} onChange={setType} options={[{ value: 'debit', title: 'Debit', text: 'Uses your own money', icon: IconWallet }, { value: 'credit', title: 'Credit', text: 'Uses money lent by the bank', icon: IconCoins }]} />
        <SelectField label="Linked account" value={account} onChange={setAccount} choices={accounts.map(accountChoice)} error={send.fields.account_no} />
        <Actions>
          <Button variant="outline" onClick={() => void navigate('/cards')}><IconX />Cancel</Button>
          <Button type="submit" busy={send.isPending}><IconSend />Send request</Button>
        </Actions>
      </form>
    </Card>
  )
}
