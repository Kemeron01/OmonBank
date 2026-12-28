import { IconAlertTriangle, IconCalendarEvent, IconCheck, IconSend2 } from '@tabler/icons-react'
import { Link, useParams } from 'react-router'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { BigAmount, Card, Columns } from '@/components/ui/card'
import { Note } from '@/components/ui/note'
import { Loaded } from '@/components/ui/state'
import { Status } from '@/components/ui/status'
import { nextPayment } from '@/features/loans/loan'
import { Schedule } from '@/features/loans/schedule'
import { useApi } from '@/lib/data'
import { formatAmount, formatDate, formatMoney } from '@/lib/format'
import type { Bank } from '@/types/bank'

// loan page
export function LoanPage() {
  const { id } = useParams()
  const loan = useApi<Bank['LoanDetails']>(`/me/loans/${id}`)
  return <Page title={`Loan No. ${id}`} back="/loans"><Loaded query={loan} lines={6}>{(data) => <LoanView loan={data} />}</Loaded></Page>
}

// loan details
function LoanView({ loan }: { loan: Bank['LoanDetails'] }) {
  const next = nextPayment(loan)
  const paid = loan.installments.filter((row) => row.status === 'paid').length
  const total = loan.installments.length
  const facts: [string, string][] = [
    ['Borrowed', formatMoney(loan.principal, loan.currency_code)],
    ['Started', formatDate(loan.start_date)],
    ['Payments made', `${paid} of ${total}`],
    ['Final payment', formatDate(loan.installments[total - 1].due_date)],
  ]
  return (
    <>
      <Columns
        side={
          next ? (
            <Card title={next.overdue ? 'Overdue payment' : 'Next payment'} icon={next.overdue ? IconAlertTriangle : IconCalendarEvent} tone={next.overdue ? 'red' : 'blue'}>
              <BigAmount name={`Due ${formatDate(next.date)}`} value={formatAmount(next.amount, loan.currency_code)} unit={loan.currency_code} />
              <Button asChild full><Link to={`/loans/${loan.loan_id}/repay`}><IconSend2 />Repay</Link></Button>
            </Card>
          ) : (
            <Note kind="success" title="The loan is repaid" icon={IconCheck}>There is nothing to pay any more.</Note>
          )
        }
      >
        <Card>
          <div className="flex items-start justify-between gap-4">
            <BigAmount name="Remaining debt" value={formatAmount(loan.remaining_debt, loan.currency_code)} unit={loan.currency_code} />
            <Status value={loan.status} />
          </div>
          <div role="progressbar" aria-label="Payments made" aria-valuenow={paid} aria-valuemin={0} aria-valuemax={total} className="h-2 overflow-hidden rounded-full bg-line">
            <div className="h-full animate-in rounded-full bg-blue transition-transform duration-500 ease-out slide-in-from-left-full" style={{ transform: `translateX(${(paid / total) * 100 - 100}%)` }} />
          </div>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {facts.map(([name, value]) => <div key={name}><dt className="text-[13px] text-muted">{name}</dt><dd className="font-semibold">{value}</dd></div>)}
          </dl>
        </Card>
      </Columns>
      <Schedule loan={loan} />
    </>
  )
}
