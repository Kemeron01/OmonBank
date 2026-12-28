import { IconCheck, IconCoins, IconEdit, IconHistory, IconSend2, IconX } from '@tabler/icons-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { BigAmount, Card, Columns, Facts } from '@/components/ui/card'
import { Actions, Field, Options, SelectField } from '@/components/ui/field'
import { Note } from '@/components/ui/note'
import { Loaded } from '@/components/ui/state'
import { Tile } from '@/components/ui/tile'
import { accountChoice, useAccounts } from '@/features/accounts/account'
import { nextPayment } from '@/features/loans/loan'
import { api } from '@/lib/api'
import { useAction, useApi, useOnceKey } from '@/lib/data'
import { formatAmount, formatMoney, maskAmount, parseMoney } from '@/lib/format'
import type { Bank } from '@/types/bank'

// repay page
export function RepayPage() {
  const { id } = useParams()
  const loan = useApi<Bank['LoanDetails']>(`/me/loans/${id}`)
  const [receipt, setReceipt] = useState<Bank['LoanPaymentResult'] | null>(null)
  return (
    <Page title="Repay a loan" back={`/loans/${id}`}>
      <Loaded query={loan} lines={6}>
        {(data) => (receipt ? <Receipt result={receipt} loan={data} /> : <RepayForm loan={data} onPaid={setReceipt} />)}
      </Loaded>
    </Page>
  )
}

// repay form
function RepayForm({ loan, onPaid }: { loan: Bank['LoanDetails']; onPaid: (result: Bank['LoanPaymentResult']) => void }) {
  const navigate = useNavigate()
  const accounts = useAccounts()
  const once = useOnceKey()
  const next = nextPayment(loan)
  const currency = loan.currency_code
  const [mode, setMode] = useState<'next' | 'other'>('next')
  const [text, setText] = useState('')
  const [accountNo, setAccountNo] = useState(loan.account_no)

  const fitting = accounts.data?.filter((account) => account.currency_code === currency && account.status === 'active') ?? []
  const account = fitting.find((item) => item.account_no === accountNo) ?? fitting[0]
  const amount = mode === 'next' ? (next?.amount ?? 0) : (parseMoney(text) ?? 0)

  const pay = useAction((body: Bank['LoanPaymentRequest']) => api<Bank['LoanPaymentResult']>(`/me/loans/${loan.loan_id}/payments`, { method: 'POST', body, idempotencyKey: once.keyFor(body) }), {
    onDone: (result) => {
      once.done()
      onPaid(result)
    },
  })

  if (!next) return <Note kind="success" title="The loan is repaid">There is nothing to pay any more.</Note>
  let error = pay.fields.amount
  if (amount > loan.remaining_debt) error = 'It is more than the remaining debt.'
  else if (account && amount > account.available_balance) error = 'Not enough money on the account.'

  return (
    <Columns
      side={
        <>
          <Card title="Where the money goes" icon={IconCoins}>
            <Facts rows={[['1. Late fee', 'Paid first'], ['2. Interest', 'Paid second'], ['3. Principal', 'The rest']]} />
            <div className="border-t pt-4"><BigAmount name="Total" value={formatAmount(amount, currency)} unit={currency} /></div>
            <Facts rows={[['Debt left after', formatMoney(Math.max(loan.remaining_debt - amount, 0), currency)]]} />
          </Card>
          <Note title="The order is always the same">The receipt shows the exact sum of every part.</Note>
        </>
      }
    >
      <Card title="Payment" icon={IconSend2}>
        <form className="flex flex-col gap-5" onSubmit={(event) => { event.preventDefault(); if (account && amount > 0 && !error) pay.mutate({ from_account_no: account.account_no, amount }) }}>
          <SelectField label="Pay from" value={account?.account_no ?? ''} onChange={setAccountNo} choices={fitting.map(accountChoice)} placeholder={`You have no active account in ${currency}`} error={pay.fields.from_account_no} />
          <Options label="How much" value={mode} onChange={setMode} options={[{ value: 'next', title: next.overdue ? 'Overdue payment' : 'Next payment', text: formatMoney(next.amount, currency), icon: IconHistory }, { value: 'other', title: 'Another amount', text: 'Any sum up to the full debt', icon: IconEdit }]} />
          {mode === 'other' ? <Field label="Amount" required inputMode="decimal" mask={maskAmount} placeholder="0.00" suffix={currency} value={text} onChange={setText} error={error} /> : error && <Note kind="error" title={error} />}
          <Actions>
            <Button variant="outline" onClick={() => void navigate(`/loans/${loan.loan_id}`)}><IconX />Cancel</Button>
            <Button type="submit" disabled={!account || amount === 0 || Boolean(error && !pay.fields.amount)} busy={pay.isPending}><IconSend2 />{pay.isPending ? 'Paying…' : `Repay ${formatMoney(amount, currency)}`}</Button>
          </Actions>
        </form>
      </Card>
    </Columns>
  )
}

// show receipt
function Receipt({ result, loan }: { result: Bank['LoanPaymentResult']; loan: Bank['Loan'] }) {
  const money = (value: number) => formatMoney(value, loan.currency_code)
  return (
    <Card className="mx-auto w-full max-w-[600px] animate-in gap-5 duration-300 ease-out fade-in-0 slide-in-from-bottom-2 sm:p-8">
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="animate-in delay-100 duration-300 ease-out fill-mode-backwards fade-in-0 zoom-in-75"><Tile icon={IconCheck} tone="green" size="lg" round /></span>
        <h2 className="text-[26px] leading-[34px] font-bold tracking-tight">The payment is received</h2>
        <p className="text-muted">Loan No. {loan.loan_id}</p>
      </div>
      <div className="divide-y border-t pt-3">
        <Facts rows={[['Late fee', money(result.late_fee_paid)], ['Interest', money(result.interest_paid)], ['Principal', money(result.principal_paid)], ['Transaction', `No. ${result.transaction_id}`]]} />
        <Facts rows={[['Remaining debt', money(result.remaining_debt)]]} />
      </div>
      <Button asChild full><Link to={`/loans/${loan.loan_id}`}><IconCoins />Back to the loan</Link></Button>
    </Card>
  )
}
