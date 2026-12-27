import { IconArrowDownLeft, IconCheck, IconHistory, IconLock, IconPlus, IconX } from '@tabler/icons-react'
import { useState } from 'react'
import { useParams } from 'react-router'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { BigAmount, Card, Columns, Facts } from '@/components/ui/card'
import { Confirm } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Failure, Loaded } from '@/components/ui/state'
import { Status } from '@/components/ui/status'
import { CustomerLead } from '@/features/staff/customers/customer-lead'
import { transactionColumns } from '@/features/staff/ledger/transaction-columns'
import { PagedList } from '@/features/staff/list'
import { OpenLink } from '@/features/staff/open-link'
import { api, ApiError } from '@/lib/api'
import { useAction, useApi, useOnceKey } from '@/lib/data'
import { formatAccount, formatAmount, formatDate, formatMoney, label, maskAmount, parseMoney } from '@/lib/format'
import type { Bank, Page as PageOf } from '@/types/bank'

type Account = Bank['AccountForStaff']

export function StaffAccountPage() {
  const { customer, no } = useParams()
  // The API has no request for one account, so take it from the accounts of the customer.
  const accounts = useApi<PageOf<Account>>(`/staff/accounts?customer_id=${customer}&limit=100`)
  return (
    <Page title="Account" text={formatAccount(no!)} back="/staff/accounts">
      <Loaded query={accounts} lines={6}>
        {(page) => {
          const account = page.items.find((item) => item.account_no === no)
          return account ? <AccountView account={account} /> : <Card><Failure error={new ApiError(404)} /></Card>
        }}
      </Loaded>
    </Page>
  )
}

function AccountView({ account }: { account: Account }) {
  const { account_no: no, currency_code: currency } = account
  return (
    <Columns side={<><Deposit account={account} /><AccountStatus account={account} /></>}>
      <Card>
        <div className="grid gap-4 sm:grid-cols-3">
          <BigAmount name="Available balance" value={formatAmount(account.available_balance, currency)} unit={currency} />
          <BigAmount name="Current balance" value={formatAmount(account.current_balance, currency)} unit={currency} />
          <BigAmount name="On hold" value={formatAmount(account.hold_balance, currency)} unit={currency} />
        </div>
        <div className="border-t pt-2">
          <Facts rows={[['Customer', <CustomerLead key="customer" id={account.customer_id} />], ['Type', label(account.type)], ['Opened', formatDate(account.opened_at)], ['Status', <Status key="status" value={account.status} />]]} />
        </div>
      </Card>
      <PagedList<Bank['TransactionForStaff']>
        path="/staff/transactions"
        filters={{ account_no: no }}
        title="Transactions"
        icon={IconHistory}
        empty="There were no operations on this account."
        rowKey={(row) => row.transaction_id}
        columns={transactionColumns({ title: '', right: true, cell: (row) => <OpenLink to={`/staff/transactions/${row.transaction_id}`} /> })}
      />
    </Columns>
  )
}

function Deposit({ account }: { account: Account }) {
  const once = useOnceKey()
  const [text, setText] = useState('')
  const [description, setDescription] = useState('Cash deposit')
  const amount = parseMoney(text)
  const deposit = useAction(
    (body: { amount: number; description: string }) => api(`/staff/accounts/${account.account_no}/deposits`, { method: 'POST', body, idempotencyKey: once.keyFor(body) }),
    {
      success: (_, body) => `${formatMoney(body.amount, account.currency_code)} is on the account.`,
      onDone: () => {
        once.done()
        setText('')
      },
    },
  )
  return (
    <Card title="Put money on the account" icon={IconPlus}>
      <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); if (amount) deposit.mutate({ amount, description: description.trim() }) }}>
        <Field label="Amount" required inputMode="decimal" mask={maskAmount} placeholder="0.00" suffix={account.currency_code} value={text} onChange={setText} error={deposit.fields.amount} />
        <Field label="Description" maxLength={200} value={description} onChange={setDescription} error={deposit.fields.description} />
        <Button type="submit" full disabled={!amount || account.status !== 'active'} busy={deposit.isPending}><IconArrowDownLeft />Deposit{amount ? ` ${formatMoney(amount, account.currency_code)}` : ''}</Button>
      </form>
    </Card>
  )
}

function AccountStatus({ account }: { account: Account }) {
  const [closing, setClosing] = useState(false)
  const change = useAction((status: Bank['AccountStatus']) => api(`/staff/accounts/${account.account_no}/status`, { method: 'PUT', body: { status } }), { success: 'The status is changed.', onDone: () => setClosing(false) })
  if (account.status === 'closed') return null
  const empty = account.current_balance === 0 && account.hold_balance === 0
  return (
    <Card title="Account status" icon={IconLock}>
      <p className="text-muted">A frozen account cannot send or receive money. Only an empty account can be closed.</p>
      {account.status === 'active'
        ? <Button full variant="outline" busy={change.isPending} onClick={() => change.mutate('frozen')}><IconLock />Freeze account</Button>
        : <Button full busy={change.isPending} onClick={() => change.mutate('active')}><IconCheck />Activate account</Button>}
      <Button full variant="outline" disabled={!empty} onClick={() => setClosing(true)}><IconX />Close account</Button>
      <Confirm open={closing} onClose={() => setClosing(false)} title="Close this account?" text="A closed account cannot be opened again." action="Close account" busy={change.isPending} onConfirm={() => change.mutate('closed')} />
    </Card>
  )
}
