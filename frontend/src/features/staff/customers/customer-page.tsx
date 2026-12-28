import { IconCoins, IconUsersGroup, IconWallet } from '@tabler/icons-react'
import { useParams } from 'react-router'
import { Page } from '@/components/layout/page'
import { Card, Columns, Facts, Item, List } from '@/components/ui/card'
import { Note } from '@/components/ui/note'
import { Loaded } from '@/components/ui/state'
import { Status } from '@/components/ui/status'
import { Avatar } from '@/components/ui/tile'
import { nameOf } from '@/features/profile/customer'
import { useCustomer } from '@/features/staff/customers/use-customer'
import { PagedList } from '@/features/staff/list'
import { OpenLink } from '@/features/staff/open-link'
import type { Session } from '@/lib/auth'
import { formatAccount, formatDate, formatMoney, formatPhone, formatRegistration, label } from '@/lib/format'
import type { Bank } from '@/types/bank'

// customer page
export function CustomerPage({ session }: { session: Session }) {
  const { id } = useParams()
  const customer = useCustomer(id)
  const sees = (department: Bank['Department']) => session.department === 'admin' || session.department === department
  return (
    <Page title="Customer" text={`No. ${id}`} back="/staff/customers">
      <Loaded query={customer} lines={6}>
        {(data) => (
          <Columns side={<Note title="Every department sees its own part">Core Banking sees accounts. Loans sees loans. The personal data is the same for everybody.</Note>}>
            <Card className="gap-2">
              <Item lead={<Avatar name={nameOf(data)} large />} title={nameOf(data)} text={data.type === 'individual' ? `Individual • Born ${formatDate(data.birth_date!)}` : `Company • Registration number ${formatRegistration(data.registration_no!)}`}><Status value={data.status} /></Item>
              <div className="border-t pt-2">
                <Facts rows={[['Email', data.email], ['Phone', data.phones.map(formatPhone).join(', ')], ['Address', `${data.address.street}, ${data.address.city}, ${data.address.zip}`], ['Risk rating', data.risk_rating ? <Status key="risk" value={data.risk_rating} /> : 'Not set']]} />
              </div>
            </Card>
            {data.owners && data.owners.length > 0 && <Card title="Owners" icon={IconUsersGroup}><List>{data.owners.map((owner) => <Item key={owner} lead={<Avatar name={owner} />} title={owner} text="Owner" />)}</List></Card>}
            {sees('core_banking') && (
              <PagedList<Bank['AccountForStaff']>
                path="/staff/accounts"
                filters={{ customer_id: id }}
                title="Accounts"
                icon={IconWallet}
                empty="The customer has no accounts."
                rowKey={(row) => row.account_no}
                columns={[
                  { title: 'Account', cell: (row) => <span className="font-semibold text-ink tabular-nums">{formatAccount(row.account_no)}</span> },
                  { title: 'Type', cell: (row) => label(row.type) },
                  { title: 'Available', right: true, cell: (row) => formatMoney(row.available_balance, row.currency_code) },
                  { title: 'Status', cell: (row) => <Status value={row.status} /> },
                  { title: '', right: true, cell: (row) => <OpenLink to={`/staff/accounts/${row.customer_id}/${row.account_no}`} /> },
                ]}
              />
            )}
            {sees('loans') && (
              <PagedList<Bank['Loan']>
                path="/staff/loans"
                filters={{ customer_id: id }}
                title="Loans"
                icon={IconCoins}
                empty="The customer has no loans."
                rowKey={(row) => row.loan_id}
                columns={[
                  { title: 'Loan', cell: (row) => <span className="font-semibold text-ink">No. {row.loan_id}</span> },
                  { title: 'Remaining debt', right: true, cell: (row) => formatMoney(row.remaining_debt, row.currency_code) },
                  { title: 'Status', cell: (row) => <Status value={row.status} /> },
                  { title: '', right: true, cell: (row) => <OpenLink to={`/staff/loans/${row.loan_id}`} /> },
                ]}
              />
            )}
          </Columns>
        )}
      </Loaded>
    </Page>
  )
}
