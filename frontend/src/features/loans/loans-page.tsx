import { IconCoins, IconFileDescription, IconPlus } from '@tabler/icons-react'
import { Link } from 'react-router'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Card, Item, List } from '@/components/ui/card'
import { Note } from '@/components/ui/note'
import { Empty, Loaded } from '@/components/ui/state'
import { Status } from '@/components/ui/status'
import { Lead, Table } from '@/components/ui/table'
import { Tile } from '@/components/ui/tile'
import { tariffText, useTariffs } from '@/features/loans/loan'
import { useApi } from '@/lib/data'
import { formatDate, formatDateTime, formatMoney } from '@/lib/format'
import type { Bank } from '@/types/bank'

// loans page
export function LoansPage() {
  const loans = useApi<Bank['Loan'][]>('/me/loans')
  const applications = useApi<Bank['LoanApplication'][]>('/me/loan-applications')
  const tariffs = useTariffs()
  const tariffOf = (id: string) => tariffs.data?.find((tariff) => tariff.tariff_id === id)
  const overdue = loans.data?.find((loan) => loan.status === 'overdue')

  return (
    <Page title="Loans" actions={<Button asChild><Link to="/loans/new"><IconPlus />Apply for a loan</Link></Button>}>
      {overdue && <Note kind="error" title={`A payment for the loan No. ${overdue.loan_id} is overdue`}>Open the loan and repay it to avoid further steps.</Note>}
      <Card title="My loans" icon={IconCoins}>
        <Loaded query={loans}>
          {(list) =>
            list.length === 0 ? <Empty icon={IconCoins} title="No loans" text="Choose an offer and send an application. A Loan Officer makes the decision." /> : (
              <List>
                {list.map((loan) => (
                  <Item key={loan.loan_id} lead={<Tile icon={IconCoins} tone={loan.status === 'overdue' ? 'red' : 'blue'} />} title={`Loan No. ${loan.loan_id}`} text={`Borrowed ${formatMoney(loan.principal, loan.currency_code)} on ${formatDate(loan.start_date)}`}>
                    <span className="text-right"><span className="block text-[13px] text-muted">Remaining debt</span><span className="font-semibold">{formatMoney(loan.remaining_debt, loan.currency_code)}</span></span>
                    <Status value={loan.status} />
                    <Button asChild variant="link"><Link to={`/loans/${loan.loan_id}`}>Open</Link></Button>
                  </Item>
                ))}
              </List>
            )
          }
        </Loaded>
      </Card>
      {applications.data && applications.data.length > 0 && (
        <Card title="My applications" icon={IconFileDescription}>
          <Table
            rows={applications.data}
            rowKey={(row) => row.loan_application_id}
            columns={[
              { title: 'Application', cell: (row) => <Lead icon={<Tile icon={IconFileDescription} />} title={`No. ${row.loan_application_id}`} text={tariffText(tariffOf(row.tariff_id))} /> },
              { title: 'Amount', right: true, cell: (row) => formatMoney(row.amount, tariffOf(row.tariff_id)?.currency_code ?? '') },
              { title: 'Sent', cell: (row) => formatDateTime(row.submitted_at) },
              { title: 'Status', cell: (row) => <Status value={row.status} /> },
            ]}
          />
        </Card>
      )}
    </Page>
  )
}
