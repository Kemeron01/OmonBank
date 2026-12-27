import { IconFileDescription } from '@tabler/icons-react'
import { useState } from 'react'
import { Page } from '@/components/layout/page'
import { Filter } from '@/components/ui/filter'
import { ApplicationStage } from '@/features/staff/applications/application-stage'
import { CustomerLead } from '@/features/staff/customers/customer-lead'
import { useCustomer } from '@/features/staff/customers/use-customer'
import { PagedList } from '@/features/staff/list'
import { OpenLink } from '@/features/staff/open-link'
import { useApi } from '@/lib/data'
import { formatDateTime, label } from '@/lib/format'
import type { Bank } from '@/types/bank'

export function ApplicationsPage({ part }: { part: 'onboarding' | 'compliance' }) {
  const [status, setStatus] = useState<'' | Bank['ApplicationStatus']>('submitted')
  return (
    <Page title="Applications" text={part === 'onboarding' ? 'New customers who wait for a data check.' : 'New customers who wait for a decision.'}>
      <Filter value={status} onChange={setStatus} options={[{ value: 'submitted', title: 'Submitted' }, { value: 'approved', title: 'Approved' }, { value: 'rejected', title: 'Rejected' }, { value: '', title: 'All' }]} />
      <PagedList<Bank['RegistrationApplication']>
        path="/staff/registration-applications"
        filters={{ status }}
        icon={IconFileDescription}
        empty="There are no applications with this status."
        rowKey={(row) => row.application_id}
        columns={[
          { title: 'Customer', cell: (row) => <CustomerLead id={row.customer_id} text={`Application No. ${row.application_id}`} /> },
          { title: 'Type', cell: (row) => <CustomerType id={row.customer_id} /> },
          { title: 'Channel', cell: (row) => label(row.channel) },
          { title: 'Sent', cell: (row) => formatDateTime(row.submitted_at) },
          { title: 'Status', cell: (row) => <Stage row={row} /> },
          { title: '', right: true, cell: (row) => <OpenLink to={`/staff/${part}/${row.application_id}`} /> },
        ]}
      />
    </Page>
  )
}

/** The list has no results of checks, so an open application is loaded in full. */
function Stage({ row }: { row: Bank['RegistrationApplication'] }) {
  const details = useApi<Bank['ApplicationDetails']>(row.status === 'submitted' ? `/staff/registration-applications/${row.application_id}` : null)
  return <ApplicationStage status={row.status} check={details.data?.verifications.at(-1)?.result} />
}

function CustomerType({ id }: { id: string }) {
  const customer = useCustomer(id)
  return customer.data ? <>{customer.data.type === 'corporate' ? 'Company' : 'Individual'}</> : null
}
