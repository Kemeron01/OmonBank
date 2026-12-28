import { IconArrowRight, IconArrowUpRight, IconCreditCard, IconHistory, IconPlus, IconSend2, IconUser, IconWallet } from '@tabler/icons-react'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { BankCard } from '@/components/bank-card'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Card, Item, List } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Empty, Loaded } from '@/components/ui/state'
import { Status } from '@/components/ui/status'
import { Steps } from '@/components/ui/steps'
import { Tile } from '@/components/ui/tile'
import { currencyLook, useAccounts } from '@/features/accounts/account'
import { TransactionTable } from '@/features/accounts/transaction-table'
import { RatesCard } from '@/features/payments/rates-card'
import { firstSteps } from '@/features/profile/customer'
import type { Session } from '@/lib/auth'
import { useApi } from '@/lib/data'
import { formatAccount, formatAmount, formatDate, formatMoney, label, maskAmount, parseMoney, shortAccount } from '@/lib/format'
import type { Bank } from '@/types/bank'

// greeting text
function greeting() {
  const hour = new Date().getHours()
  return hour < 5 ? 'Good night' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
}

// overview page
export function OverviewPage({ session }: { session: Session }) {
  const accounts = useAccounts()
  const active = session.customer_status === 'active'
  return (
    <Page title={`${greeting()}, ${session.display_name.split(' ')[0]}`} actions={active && accounts.data?.length ? <Button asChild><Link to="/transfers/new"><IconArrowUpRight />New transfer</Link></Button> : undefined}>
      {!active ? (
        <Start title={session.customer_status === 'blocked' ? 'Your profile is blocked' : 'Finish your registration'} text={session.customer_status === 'blocked' ? 'Please contact the bank.' : 'The bank must check your data before you can open an account.'} step={0}>
          <Button asChild><Link to="/profile"><IconUser />Open the profile</Link></Button>
        </Start>
      ) : (
        <Loaded query={accounts} lines={6}>
          {(list) =>
            list.length === 0 ? (
              <Start title="Your profile is approved" text="Open your first account to receive money, order a card and make transfers." step={2}>
                <Button asChild><Link to="/accounts/new"><IconArrowRight />Open an account</Link></Button>
              </Start>
            ) : (
              <Dashboard accounts={list} name={session.display_name} />
            )
          }
        </Loaded>
      )}
    </Page>
  )
}

// first steps
function Start({ title, text, step, children }: { title: string; text: string; step: number; children: ReactNode }) {
  return (
    <>
      <Steps names={firstSteps} current={step} />
      <Card><Empty icon={IconWallet} title={title} text={text}>{children}</Empty></Card>
    </>
  )
}

// show dashboard
function Dashboard({ accounts, name }: { accounts: Bank['Account'][]; name: string }) {
  const [main] = accounts
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_376px]">
      <div className="flex min-w-0 flex-col gap-6">
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold">Available balance</h2>
            <Button asChild variant="link"><Link to="/accounts">{main.currency_code} account {shortAccount(main.account_no)}<IconArrowRight /></Link></Button>
          </div>
          <div>
            <div className="text-[36px] leading-[48px] font-bold tracking-[-0.04em] sm:text-[42px] sm:leading-[56px]">
              {formatAmount(main.available_balance, main.currency_code)} <span className="text-lg font-medium tracking-normal text-muted">{main.currency_code}</span>
            </div>
            <div className="mt-1 flex flex-wrap gap-x-6 gap-y-1 text-[14px] text-muted">
              <span>Current <strong className="ml-1 font-semibold text-ink">{formatAmount(main.current_balance, main.currency_code)}</strong></span>
              <span>On hold <strong className="ml-1 font-semibold text-ink">{formatAmount(main.hold_balance, main.currency_code)}</strong></span>
            </div>
          </div>
          <div className="divide-y border-t">
            {accounts.map((account) => (
              <Item key={account.account_no} lead={<Tile {...currencyLook(account.currency_code)} />} title={`${label(account.type)} account`} text={`${account.currency_code} ${shortAccount(account.account_no)}`}>
                {account.status !== 'active' && <Status value={account.status} />}
                <span className="font-semibold">{formatMoney(account.available_balance, account.currency_code)}</span>
              </Item>
            ))}
          </div>
        </Card>
        <Recent account={main} />
      </div>
      <div className="flex min-w-0 flex-col gap-6">
        <MyCard name={name} />
        <QuickTransfer currency={main.currency_code} />
        <RatesCard action={<Button asChild variant="link"><Link to="/exchange">Exchange<IconArrowRight /></Link></Button>} />
      </div>
    </div>
  )
}

// recent transactions
function Recent({ account }: { account: Bank['Account'] }) {
  const history = useApi<Bank['TransactionPage']>(`/me/accounts/${account.account_no}/transactions?limit=5`)
  return (
    <Card title="Recent transactions" icon={IconHistory} action={<Button asChild variant="link"><Link to="/transactions">View all<IconArrowRight /></Link></Button>}>
      <Loaded query={history} lines={5}>
        {(page) => (page.items.length > 0 ? <TransactionTable rows={page.items} /> : <Empty icon={IconHistory} title="No transactions yet" text="Ask a bank employee to put money on your account." />)}
      </Loaded>
    </Card>
  )
}

// show card
function MyCard({ name }: { name: string }) {
  const cards = useApi<Bank['Card'][]>('/me/cards')
  return (
    <Card title="My card" icon={IconCreditCard} action={<Button asChild variant="link"><Link to="/cards">Manage<IconArrowRight /></Link></Button>}>
      <Loaded query={cards} lines={2}>
        {(list) => {
          const card = list.find((item) => item.status === 'active') ?? list.find((item) => item.status !== 'blocked')
          return card ? (
            <>
              <BankCard card={card} holder={name} className="max-w-none" />
              <div className="flex items-center justify-between text-[14px] text-muted"><Status value={card.status} />Expires {formatDate(card.expiry_date).slice(3)}</div>
            </>
          ) : (
            <List>
              <Item title="No cards yet" text="Order a physical or a virtual card.">
                <Button asChild variant="soft" size="sm"><Link to="/cards/new"><IconPlus />Request</Link></Button>
              </Item>
            </List>
          )
        }}
      </Loaded>
    </Card>
  )
}

// quick transfer
function QuickTransfer({ currency }: { currency: string }) {
  const navigate = useNavigate()
  const [to, setTo] = useState('')
  const [amount, setAmount] = useState('')
  const [wrong, setWrong] = useState(false)
  return (
    <Card title="Quick transfer" icon={IconSend2}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (!parseMoney(amount)) return setWrong(true)
          void navigate(`/transfers/new?${new URLSearchParams({ to: to.replace(/\s/g, ''), amount })}`)
        }}
      >
        <Field label="To account" required minLength={24} maxLength={24} placeholder="2020 8000 …" mask={formatAccount} inputMode="numeric" icon={IconWallet} value={to} onChange={setTo} />
        <Field label="Amount" required inputMode="decimal" mask={maskAmount} placeholder="0.00" suffix={currency} value={amount} onChange={(value) => { setAmount(value); setWrong(false) }} error={wrong ? 'Enter a sum, for example 1,250.50.' : undefined} />
        <Button type="submit" full><IconSend2 />Continue</Button>
      </form>
    </Card>
  )
}
