import { IconChartLine, IconEdit, IconPercentage, IconSend, IconX } from '@tabler/icons-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { BigAmount, Card, Columns, Facts } from '@/components/ui/card'
import { Actions, Field, SelectField } from '@/components/ui/field'
import { Note } from '@/components/ui/note'
import { Loaded } from '@/components/ui/state'
import { accountChoice, useAccounts } from '@/features/accounts/account'
import { monthlyPayment, useTariffs } from '@/features/loans/loan'
import { api } from '@/lib/api'
import { cn } from '@/lib/cn'
import { useAction } from '@/lib/data'
import { formatAmount, formatMoney, formatPercent, maskAmount, parseMoney } from '@/lib/format'
import type { Bank } from '@/types/bank'

// apply page
export function ApplyPage() {
  const tariffs = useTariffs()
  return <Page title="Apply for a loan" back="/loans"><Loaded query={tariffs} lines={6}>{(list) => <ApplyForm tariffs={list} />}</Loaded></Page>
}

// apply form
function ApplyForm({ tariffs }: { tariffs: Bank['LoanTariff'][] }) {
  const navigate = useNavigate()
  const accounts = useAccounts()
  const [tariffId, setTariffId] = useState(tariffs[0]?.tariff_id)
  const [text, setText] = useState('')
  const [accountNo, setAccountNo] = useState('')

  const tariff = tariffs.find((item) => item.tariff_id === tariffId)
  const fitting = accounts.data?.filter((account) => account.currency_code === tariff?.currency_code && account.status === 'active') ?? []
  const account = fitting.find((item) => item.account_no === accountNo) ?? fitting[0]
  const amount = parseMoney(text)
  const send = useAction((body: Bank['LoanApplicationCreate']) => api('/me/loan-applications', { method: 'POST', body }), { success: 'The application is sent.', onDone: () => void navigate('/loans') })

  if (!tariff) return <Card><p className="text-muted">There are no offers now.</p></Card>
  const currency = tariff.currency_code
  const error = amount !== null && amount > tariff.max_amount ? `The offer allows up to ${formatMoney(tariff.max_amount, currency)}.` : send.fields.amount
  const monthly = amount && !error ? monthlyPayment(amount, tariff) : 0

  return (
    <Columns
      side={
        <>
          <Card title="Estimate" icon={IconChartLine}>
            <BigAmount name="Monthly payment" value={formatAmount(monthly, currency)} unit={currency} />
            <div className="border-t pt-3">
              <Facts rows={[['Loan amount', formatMoney(monthly ? amount! : 0, currency)], ['Total interest', formatMoney(monthly ? monthly * tariff.term - amount! : 0, currency)], ['Total to repay', formatMoney(monthly * tariff.term, currency)]]} />
            </div>
          </Card>
          <Note title="A Loan Officer makes the decision">The money comes to your account right after the approval.</Note>
        </>
      }
    >
      <Card title="Choose an offer" icon={IconPercentage}>
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="sr-only">Offer</legend>
          {tariffs.map((item) => (
            <label key={item.tariff_id} className={cn('cursor-pointer rounded-xl border p-5 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue', item === tariff ? 'border-blue bg-blue-soft' : 'hover:bg-canvas')}>
              <input type="radio" name="tariff" className="sr-only" checked={item === tariff} onChange={() => setTariffId(item.tariff_id)} />
              <span className="mb-3 block text-base font-semibold">Loan in {item.currency_code}</span>
              <BigAmount name="Annual interest" value={formatPercent(item.interest_rate)} />
              <div className="mt-2"><Facts rows={[['Up to', formatMoney(item.max_amount, item.currency_code)], ['Term', `${item.term} months`], ['Late fee', formatMoney(item.late_fee, item.currency_code)]]} /></div>
            </label>
          ))}
        </fieldset>
      </Card>
      <Card title="Your request" icon={IconEdit}>
        <form className="flex flex-col gap-5" onSubmit={(event) => { event.preventDefault(); if (amount && account && monthly) send.mutate({ tariff_id: tariff.tariff_id, account_no: account.account_no, amount }) }}>
          <Field label="Amount" required inputMode="decimal" mask={maskAmount} placeholder="0.00" suffix={currency} value={text} onChange={setText} error={error} />
          <SelectField label="Send the money to" value={account?.account_no ?? ''} onChange={setAccountNo} choices={fitting.map(accountChoice)} placeholder={`Open an account in ${currency} first`} error={send.fields.account_no} />
          <Actions>
            <Button variant="outline" onClick={() => void navigate('/loans')}><IconX />Cancel</Button>
            <Button type="submit" disabled={!account || !monthly} busy={send.isPending}><IconSend />Send application</Button>
          </Actions>
        </form>
      </Card>
    </Columns>
  )
}
