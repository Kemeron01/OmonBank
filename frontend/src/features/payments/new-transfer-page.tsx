import { IconArrowLeft, IconArrowRight, IconBuildingBank, IconEdit, IconFileDescription, IconSend2, IconWallet, IconWorld, IconX } from '@tabler/icons-react'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { BigAmount, Card, Columns, Facts, Item } from '@/components/ui/card'
import { Actions, Field, Options, SelectField } from '@/components/ui/field'
import { Note } from '@/components/ui/note'
import { Empty, Loaded } from '@/components/ui/state'
import { Steps } from '@/components/ui/steps'
import { Tile } from '@/components/ui/tile'
import { accountChoice, accountName, useAccounts } from '@/features/accounts/account'
import { useQuote, useSendPayment } from '@/features/payments/payment'
import { formatAccount, formatAmount, formatMoney, formatRate, maskAmount, parseMoney } from '@/lib/format'
import type { Bank } from '@/types/bank'

const steps = ['Transfer details', 'Review', 'Receipt']

export function NewTransferPage() {
  const accounts = useAccounts()
  return (
    <Loaded query={accounts}>
      {(list) => {
        const active = list.filter((account) => account.status === 'active')
        return active.length > 0 ? <Transfer accounts={active} /> : (
          <Page title="New transfer" back="/transfers">
            <Card>
              <Empty icon={IconWallet} title="No active account" text="You need an active account to send money.">
                <Button asChild><Link to="/accounts/new">Open an account</Link></Button>
              </Empty>
            </Card>
          </Page>
        )
      }}
    </Loaded>
  )
}

function Transfer({ accounts }: { accounts: Bank['Account'][] }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [step, setStep] = useState(0)
  const [fromNo, setFromNo] = useState(params.get('from') ?? '')
  const [type, setType] = useState<Bank['PaymentRequest']['type']>('inner')
  const [to, setTo] = useState(formatAccount(params.get('to') ?? ''))
  const [bankName, setBankName] = useState('')
  const [amountText, setAmountText] = useState(params.get('amount') ?? '')
  const [purpose, setPurpose] = useState('')
  const [checked, setChecked] = useState(false)

  const from = accounts.find((account) => account.account_no === fromNo) ?? accounts[0]
  const currency = from.currency_code
  const amount = parseMoney(amountText)
  const toNo = to.replace(/\s/g, '').toUpperCase()
  const inner = type === 'inner'

  const canQuote = inner && toNo.length >= 20 && amount !== null && amount > 0
  const quote = useQuote(canQuote ? { from_account_no: from.account_no, to_account_no: toNo, amount } : null)
  const send = useSendPayment(() => setStep(0))

  const problems: Record<string, string | undefined> = { ...send.fields, ...quote.error?.fields }
  if (quote.error?.status === 404) problems.to_account_no = 'There is no such account in OmonBank.'
  if (checked && !amount) problems.amount = 'Enter a sum, for example 1,250.50.'
  if (amount !== null && amount > from.available_balance) problems.amount = 'Not enough money on the account.'

  const receives = inner ? quote.data : amount ? { receiver_amount: amount, receiver_currency_code: currency, rate: null } : undefined
  const other = receives && receives.receiver_currency_code !== currency

  if (step === 1 && amount) {
    return (
      <Page title="Review transfer">
        <Steps names={steps} current={1} />
        <Card className="mx-auto w-full max-w-[672px] animate-in gap-5 duration-300 ease-out fade-in-0 slide-in-from-right-4 sm:p-8">
          <div className="flex items-start justify-between gap-4">
            <BigAmount name="You are sending" value={formatAmount(amount, currency)} unit={currency} />
            <Button variant="link" onClick={() => setStep(0)}><IconArrowLeft />Edit details</Button>
          </div>
          <div className="rounded-xl bg-canvas px-4">
            <Item lead={<Tile icon={inner ? IconWallet : IconWorld} tone="violet" round />} title={<span className="tabular-nums">{formatAccount(toNo)}</span>} text={inner ? 'Inside OmonBank' : bankName} />
          </div>
          <Facts
            rows={[
              ['From', accountName(from)],
              ...(purpose ? [['Purpose', purpose] as [string, string]] : []),
              ...(other ? [['The receiver gets', formatMoney(receives.receiver_amount, receives.receiver_currency_code)], ['Rate', formatRate(receives.rate!)]] as [string, string][] : []),
              ['Total to pay', formatMoney(amount, currency)],
              ['Available after transfer', formatMoney(from.available_balance - amount, currency)],
            ]}
          />
          <Note kind="warning" title="Check the details carefully">{other ? 'The bank uses the rate at the moment of the transfer.' : 'The transfer is sent as soon as you confirm it.'}</Note>
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" onClick={() => void navigate('/transfers')}><IconX />Cancel</Button>
            <Button className="flex-1" busy={send.isPending} onClick={() => send.submit({ from_account_no: from.account_no, type, to_account_no: toNo, amount, purpose: purpose.trim(), ...(inner ? {} : { bank_name: bankName.trim() }) })}>
              <IconSend2 />{send.isPending ? 'Sending…' : `Confirm and send ${formatMoney(amount, currency)}`}
            </Button>
          </div>
        </Card>
      </Page>
    )
  }

  function review() {
    setChecked(true)
    if (!amount || amount > from.available_balance) return
    // For an inner transfer the server must know the receiver first.
    if (inner && !quote.data) return
    send.reset()
    setStep(1)
  }

  return (
    <Page title="New transfer" back="/transfers">
      <Steps names={steps} current={0} />
      <Columns
        side={
          <>
            <Card title="Transfer summary" icon={IconFileDescription}>
              <Facts rows={[['Amount', amount ? formatMoney(amount, currency) : '—'], ['The receiver gets', receives ? formatMoney(receives.receiver_amount, receives.receiver_currency_code) : '—'], ...(other ? [['Rate', formatRate(receives.rate!)] as [string, string]] : [])]} />
              <div className="border-t pt-4"><BigAmount name="Total to pay" value={formatAmount(amount ?? 0, currency)} unit={currency} /></div>
              <Facts rows={[['Available after transfer', formatMoney(from.available_balance - (problems.amount ? 0 : (amount ?? 0)), currency)]]} />
            </Card>
            <Note title="Check the account number">{inner ? 'You can still make changes on the next screen.' : 'The bank cannot see who owns an account in another bank.'}</Note>
          </>
        }
      >
        <Card title="Transfer details" icon={IconSend2}>
          <form className="flex flex-col gap-5" onSubmit={(event) => { event.preventDefault(); review() }}>
            <SelectField label="From" value={from.account_no} onChange={setFromNo} choices={accounts.map(accountChoice)} />
            <Options label="Where to" value={type} onChange={setType} options={[{ value: 'inner', title: 'To an OmonBank account', text: 'Any currency', icon: IconWallet }, { value: 'outer', title: 'To another bank', text: 'Same currency only', icon: IconWorld }]} />
            {!inner && <div className="animate-in duration-200 ease-out fade-in-0 slide-in-from-top-1"><Field label="Bank name" required maxLength={100} icon={IconBuildingBank} value={bankName} onChange={setBankName} error={problems.bank_name} /></div>}
            <Field label="Account number" required inputMode={inner ? 'numeric' : 'text'} minLength={inner ? 24 : 9} maxLength={inner ? 24 : 42} placeholder={inner ? '2020 8000 …' : undefined} mask={formatAccount} icon={IconWallet} value={to} onChange={setTo} error={problems.to_account_no ?? (quote.error && quote.error.status !== 422 && quote.error.status !== 404 ? quote.error.message : undefined)} />
            <Field label="Amount" required inputMode="decimal" mask={maskAmount} placeholder="0.00" suffix={currency} value={amountText} onChange={setAmountText} error={problems.amount} />
            <Field label="Purpose" maxLength={200} icon={IconEdit} placeholder="Optional" value={purpose} onChange={setPurpose} error={problems.purpose} />
            <Actions>
              <Button variant="outline" onClick={() => void navigate('/transfers')}><IconX />Cancel</Button>
              <Button type="submit" disabled={canQuote && !quote.data && !quote.error}>Review transfer<IconArrowRight /></Button>
            </Actions>
          </form>
        </Card>
      </Columns>
    </Page>
  )
}
