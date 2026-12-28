import { IconCoins } from '@tabler/icons-react'
import { useParams } from 'react-router'
import { Page } from '@/components/layout/page'
import { Card, Columns, Facts } from '@/components/ui/card'
import { Loaded } from '@/components/ui/state'
import { Status } from '@/components/ui/status'
import { Schedule } from '@/features/loans/schedule'
import { LoanCustomer } from '@/features/staff/loans/staff-loans-page'
import { OpenLink } from '@/features/staff/open-link'
import { useApi } from '@/lib/data'
import { formatAccount, formatDate, formatMoney } from '@/lib/format'
import type { Bank } from '@/types/bank'

// loan page
export function StaffLoanPage() {
  const { id } = useParams()
  const loan = useApi<Bank['LoanDetails']>(`/staff/loans/${id}`)
  return (
    <Page title={`Loan No. ${id}`} text="Schedule and payments." back="/staff/loans">
      <Loaded query={loan} lines={8}>
        {(data) => (
          <Columns
            side={
              <Card title="Loan" icon={IconCoins}>
                <LoanCustomer loan={data} text="Borrower" />
                <Facts
                  rows={[
                    ['Borrowed', formatMoney(data.principal, data.currency_code)],
                    ['Remaining debt', formatMoney(data.remaining_debt, data.currency_code)],
                    ['Started', formatDate(data.start_date)],
                    ['Account', formatAccount(data.account_no)],
                    ['Application', <OpenLink key="application" to={`/staff/loan-applications/${data.loan_application_id}`} title={`No. ${data.loan_application_id}`} />],
                    ['Status', <Status key="status" value={data.status} />],
                  ]}
                />
              </Card>
            }
          >
            <Schedule loan={data} />
          </Columns>
        )}
      </Loaded>
    </Page>
  )
}
