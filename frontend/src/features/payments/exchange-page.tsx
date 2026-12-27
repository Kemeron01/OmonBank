import { IconArrowLeft, IconArrowRight, IconArrowsExchange, IconPlus } from '@tabler/icons-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { BigAmount, Card, Columns, Facts } from '@/components/ui/card'
import { Field, SelectField } from '@/components/ui/field'
import { Note } from '@/components/ui/note'
import { Empty, Loaded } from '@/components/ui/state'
import { accountChoice, accountName, useAccounts } from '@/features/accounts/account'
import { useQuote, useSendPayment } from '@/features/payments/payment'
import { RatesCard } from '@/features/payments/rates-card'
import { formatAmount, formatMoney, formatRate, maskAmount, parseMoney } from '@/lib/format'
import type { Bank } from '@/types/bank'

/** An exchange is a transfer between two own accounts in different currencies. */
export function ExchangePage() {
  const accounts = useAccounts()
  return (
    <Page title="Exchange">
      <Columns side={<RatesCard />}>
        <Loaded query={accounts}>
          {(list) => {
            const active = list.filter((account) => account.status === 'active')
            return new Set(active.map((account) => account.currency_code)).size > 1 ? <Calculator accounts={active} /> : (
              <Card>
                <Empty icon={IconArrowsExchange} title="You need two currencies" text="Open one more account in another currency to exchange money.">
                  <Button asChild><Link to="/accounts/new"><IconPlus />Open an account</Link></Button>
                </Empty>
              </Card>
            )
          }}
        </Loaded>
      </Columns>
    </Page>
  )
}

function Calculator({ accounts }: { accounts: Bank['Account'][] }) {
  const [params] = useSearchParams()
  const [fromNo, setFromNo] = useState(params.get('from') ?? '')
  const [toNo, setToNo] = useState('')
  const [text, setText] = useState('')
  const [review, setReview] = useState(false)

  const from = accounts.find((account) => account.account_no === fromNo) ?? accounts[0]
  const targets = accounts.filter((account) => account.currency_code !== from.currency_code)
  const to = targets.find((account) => account.account_no === toNo) ?? targets[0]
  const amount = parseMoney(text)
  const tooMuch = amount !== null && amount > from.available_balance

  const body = amount ? { from_account_no: from.account_no, to_account_no: to.account_no, amount } : null
  const quote = useQuote(body)
  const send = useSendPayment(() => setReview(false))
  const gets = quote.data?.receiver_amount
  const error = tooMuch ? 'Not enough money on the account.' : (quote.error?.fields.amount ?? send.fields.amount ?? quote.error?.message)

  if (review && body && gets !== undefined) {
    return (
      <Card key="review" title="You exchange" icon={IconArrowsExchange} className="animate-in gap-5 duration-300 ease-out fade-in-0 slide-in-from-right-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl bg-canvas p-5"><BigAmount name="You pay" value={formatAmount(body.amount, from.currency_code)} unit={from.currency_code} /><div className="mt-1 text-[14px] text-muted">{accountName(from)}</div></div>
          <div className="rounded-xl bg-canvas p-5"><BigAmount name="You receive" value={formatAmount(gets, to.currency_code)} unit={to.currency_code} /><div className="mt-1 text-[14px] text-muted">{accountName(to)}</div></div>
        </div>
        <Facts
          rows={[
            ['Rate', <Rate key="rate" quote={quote.data!} />],
            [`${from.currency_code} account after exchange`, formatMoney(from.available_balance - body.amount, from.currency_code)],
            [`${to.currency_code} account after exchange`, formatMoney(to.available_balance + gets, to.currency_code)],
          ]}
        />
        <Note kind="warning" title="The rate can change until you confirm">The bank uses the rate at the moment of the exchange.</Note>
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" onClick={() => setReview(false)}><IconArrowLeft />Edit</Button>
          <Button className="flex-1" busy={send.isPending} onClick={() => send.submit({ ...body, type: 'inner', purpose: 'Currency exchange' })}>
            <IconArrowsExchange />{send.isPending ? 'Exchanging…' : `Exchange ${formatMoney(body.amount, from.currency_code)}`}
          </Button>
        </div>
      </Card>
    )
  }

  return (
    <Card key="edit" title="Currency calculator" icon={IconArrowsExchange} className="animate-in duration-200 ease-out fade-in-0">
      <form className="flex flex-col gap-5" onSubmit={(event) => { event.preventDefault(); if (gets !== undefined && !tooMuch) setReview(true) }}>
        <Field label="You pay" required inputMode="decimal" mask={maskAmount} placeholder="0.00" suffix={from.currency_code} value={text} onChange={setText} error={error} />
        <SelectField label="From account" value={from.account_no} onChange={setFromNo} choices={accounts.map(accountChoice)} />
        <div className="flex items-center gap-4">
          <span className="h-px flex-1 bg-line" />
          <button type="button" aria-label="Swap the accounts" onClick={() => { setFromNo(to.account_no); setToNo(from.account_no); setText(gets !== undefined ? formatAmount(gets, to.currency_code) : '') }} className="flex h-11 items-center gap-2 rounded-xl bg-blue-soft px-4 text-[14px] font-semibold text-blue transition-[background-color,scale] duration-150 ease-out hover:bg-[#dbe5ff] active:scale-[0.97]">
            <IconArrowsExchange className="size-[18px]" aria-hidden />
            {quote.data ? <Rate quote={quote.data} /> : 'Swap'}
          </button>
          <span className="h-px flex-1 bg-line" />
        </div>
        <Field label="You receive" readOnly suffix={to.currency_code} value={gets === undefined ? '' : formatAmount(gets, to.currency_code)} placeholder="0.00" />
        <SelectField label="To account" value={to.account_no} onChange={setToNo} choices={targets.map(accountChoice)} />
        <div className="border-t pt-5">
          <Button type="submit" full disabled={gets === undefined || tooMuch}>Review exchange<IconArrowRight /></Button>
        </div>
      </form>
    </Card>
  )
}

/** The server says how many units of the second currency one unit of the first gives. */
function Rate({ quote }: { quote: Bank['PaymentQuote'] }) {
  const rate = Number(quote.rate)
  return rate >= 1
    ? <>1 {quote.currency_code} = {formatRate(quote.rate!)} {quote.receiver_currency_code}</>
    : <>1 {quote.receiver_currency_code} = {formatRate(String(quote.amount / quote.receiver_amount))} {quote.currency_code}</>
}
