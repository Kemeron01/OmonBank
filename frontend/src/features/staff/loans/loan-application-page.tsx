import { IconCheck, IconCoins, IconShieldCheck, IconX } from '@tabler/icons-react'
import { useState, type ReactNode } from 'react'
import { useParams } from 'react-router'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Card, Columns, Facts, Item, List } from '@/components/ui/card'
import { Confirm } from '@/components/ui/dialog'
import { Note } from '@/components/ui/note'
import { Loaded } from '@/components/ui/state'
import { Status } from '@/components/ui/status'
import { Tile } from '@/components/ui/tile'
import { monthlyPayment, tariffText, useTariffs } from '@/features/loans/loan'
import { CustomerLead } from '@/features/staff/customers/customer-lead'
import { useCustomer } from '@/features/staff/customers/use-customer'
import { OpenLink } from '@/features/staff/open-link'
import { api } from '@/lib/api'
import { useAction, useApi } from '@/lib/data'
import { formatAccount, formatDateTime, formatMoney } from '@/lib/format'
import type { Bank, Page as PageOf } from '@/types/bank'

// application page
export function LoanApplicationPage() {
  const { id } = useParams()
  const application = useApi<Bank['LoanApplication']>(`/staff/loan-applications/${id}`)
  return <Page title="Loan decision" text={`Application No. ${id}. Check the customer before you decide.`} back="/staff/loan-applications"><Loaded query={application} lines={6}>{(data) => <Decision application={data} />}</Loaded></Page>
}

// make decision
function Decision({ application }: { application: Bank['LoanApplication'] }) {
  const [asking, setAsking] = useState<'approved' | 'rejected' | null>(null)
  const tariff = useTariffs().data?.find((item) => item.tariff_id === application.tariff_id)
  const customer = useCustomer(application.customer_id)
  const loans = useApi<PageOf<Bank['Loan']>>(`/staff/loans?customer_id=${application.customer_id}&limit=100`)
  const others = loans.data?.items.filter((loan) => loan.loan_id !== application.loan_id) ?? []
  const overdue = others.filter((loan) => loan.status === 'overdue').length
  const currency = tariff?.currency_code ?? ''
  const pending = application.status === 'pending'
  const decide = useAction((decision: 'approved' | 'rejected') => api(`/staff/loan-applications/${application.loan_application_id}/decision`, { method: 'POST', body: { decision } }), {
    success: (_, decision) => (decision === 'approved' ? 'The loan is approved, the money is sent.' : 'The application is rejected.'),
    onDone: () => setAsking(null),
  })

  return (
    <Columns
      side={
        <>
          {pending && (
            <Card title="Decision" icon={IconCheck}>
              <p className="text-muted">Approval creates the repayment schedule and sends the money at once.</p>
              <Button full disabled={!loans.data || overdue > 0} onClick={() => setAsking('approved')}><IconCheck />Approve</Button>
              <Button full variant="outline" onClick={() => setAsking('rejected')}><IconX />Reject</Button>
            </Card>
          )}
          <Card title="Risk" icon={IconShieldCheck}>
            <Facts rows={[['Risk rating', customer.data?.risk_rating ? <Status key="risk" value={customer.data.risk_rating} /> : 'Not set'], ['Overdue loans', <span key="overdue" className={overdue ? 'text-red' : undefined}>{loans.data ? overdue : '…'}</span>]]} />
          </Card>
          {overdue > 0 && pending && <Note kind="warning" title="The customer has an overdue loan">The bank cannot approve a new loan until it is repaid.</Note>}
        </>
      }
    >
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3"><CustomerLead id={application.customer_id} text={`Customer No. ${application.customer_id}`} /><Status value={application.status} /></div>
        <div className="border-t pt-2">
          <Facts
            rows={[
              ['Amount', formatMoney(application.amount, currency)],
              ['Tariff', tariffText(tariff)],
              ...(tariff ? [['Monthly payment', formatMoney(monthlyPayment(application.amount, tariff), currency)] as [string, string]] : []),
              ['Send the money to', formatAccount(application.account_no)],
              ['Sent', formatDateTime(application.submitted_at)],
              ...(application.decision_date ? [['Decided', formatDateTime(application.decision_date)] as [string, string]] : []),
              ...(application.loan_id ? [['Loan', <OpenLink key="loan" to={`/staff/loans/${application.loan_id}`} title={`No. ${application.loan_id}`} />] as [string, ReactNode]] : []),
            ]}
          />
        </div>
      </Card>
      <Card title="Other loans" icon={IconCoins}>
        <Loaded query={loans} lines={1}>
          {() => (others.length === 0 ? <p className="text-muted">The customer has no other loans.</p> : (
            <List>
              {others.map((loan) => (
                <Item key={loan.loan_id} lead={<Tile icon={IconCoins} tone={loan.status === 'overdue' ? 'red' : 'blue'} />} title={`Loan No. ${loan.loan_id}`} text={`Debt left ${formatMoney(loan.remaining_debt, loan.currency_code)}`}>
                  <Status value={loan.status} /><OpenLink to={`/staff/loans/${loan.loan_id}`} />
                </Item>
              ))}
            </List>
          ))}
        </Loaded>
      </Card>
      <Confirm open={asking !== null} onClose={() => setAsking(null)} title={asking === 'rejected' ? 'Reject this application?' : 'Approve this loan?'} text={asking === 'rejected' ? 'The customer can send a new application.' : `${formatMoney(application.amount, currency)} go to the account of the customer at once.`} action={asking === 'rejected' ? 'Reject' : 'Approve'} busy={decide.isPending} onConfirm={() => asking && decide.mutate(asking)} />
    </Columns>
  )
}
