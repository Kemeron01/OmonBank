import { IconCheck, IconLock, IconWallet, IconX } from '@tabler/icons-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Card, Columns, Facts } from '@/components/ui/card'
import { Actions, Options } from '@/components/ui/field'
import { Note } from '@/components/ui/note'
import { Loaded } from '@/components/ui/state'
import { currencyLook } from '@/features/accounts/account'
import { api } from '@/lib/api'
import { useAction, useApi } from '@/lib/data'
import { formatMoney, label } from '@/lib/format'
import type { Bank } from '@/types/bank'

// open account
export function OpenAccountPage() {
  const navigate = useNavigate()
  const currencies = useApi<Bank['Currency'][]>('/currencies')
  const [type, setType] = useState<Bank['AccountType']>('checking')
  const [currency, setCurrency] = useState('UZS')

  const open = useAction(() => api<Bank['Account']>('/me/accounts', { method: 'POST', body: { type, currency_code: currency } }), {
    success: 'The account is open.',
    onDone: () => void navigate('/accounts'),
  })

  return (
    <Page title="Open an account" back="/accounts">
      <Columns
        side={
          <>
            <Card title="New account" icon={IconWallet}>
              <Facts rows={[['Type', label(type)], ['Currency', currency], ['Starting balance', formatMoney(0, currency)]]} />
            </Card>
            <Note title="The number is issued at once">You can use the account right after it is opened.</Note>
          </>
        }
      >
        <Card title="Account details" icon={IconWallet}>
          <form className="flex flex-col gap-5" onSubmit={(event) => { event.preventDefault(); open.mutate() }}>
            <Options
              label="Account type"
              value={type}
              onChange={setType}
              options={[
                { value: 'checking', title: 'Checking', text: 'Payments and transfers', icon: IconWallet },
                { value: 'savings', title: 'Savings', text: 'Money you keep apart', icon: IconLock },
              ]}
            />
            <Loaded query={currencies} lines={2}>
              {(list) => (
                <Options label="Currency" value={currency} onChange={setCurrency} options={list.map((item) => ({ value: item.currency_code, title: item.currency_code, text: item.name, icon: currencyLook(item.currency_code).icon }))} />
              )}
            </Loaded>
            <Actions>
              <Button variant="outline" onClick={() => void navigate('/accounts')}><IconX />Cancel</Button>
              <Button type="submit" busy={open.isPending}><IconCheck />Open account</Button>
            </Actions>
          </form>
        </Card>
      </Columns>
    </Page>
  )
}
