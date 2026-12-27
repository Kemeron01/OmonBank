import { IconSearch, IconUsersGroup } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { formatPhone } from '@/lib/format'
import { Page } from '@/components/layout/page'
import { Field } from '@/components/ui/field'
import { Filter } from '@/components/ui/filter'
import { Status } from '@/components/ui/status'
import { Lead } from '@/components/ui/table'
import { Avatar } from '@/components/ui/tile'
import { nameOf } from '@/features/profile/customer'
import { PagedList } from '@/features/staff/list'
import { OpenLink } from '@/features/staff/open-link'
import type { Bank } from '@/types/bank'

export function CustomersPage() {
  const [text, setText] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<'' | Bank['CustomerStatus']>('')

  // Search when the typing stops, not after every letter.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300)
    return () => clearTimeout(timer)
  }, [text])

  return (
    <Page title="Customers" text="Every employee can look at customers.">
      <Field label="Search" type="search" icon={IconSearch} placeholder="Name, company or email" value={text} onChange={setText} />
      <Filter value={status} onChange={setStatus} options={[{ value: '', title: 'All' }, { value: 'pending', title: 'Pending' }, { value: 'active', title: 'Active' }, { value: 'rejected', title: 'Rejected' }, { value: 'blocked', title: 'Blocked' }]} />
      <PagedList<Bank['CustomerForStaff']>
        path="/staff/customers"
        filters={{ search, status }}
        icon={IconUsersGroup}
        empty="No customer fits this search."
        rowKey={(row) => row.customer_id}
        columns={[
          { title: 'Customer', cell: (row) => <Lead icon={<Avatar name={nameOf(row)} />} title={nameOf(row)} text={row.email} /> },
          { title: 'Type', cell: (row) => (row.type === 'corporate' ? 'Company' : 'Individual') },
          { title: 'Phone', cell: (row) => row.phones[0] && <span className="whitespace-nowrap">{formatPhone(row.phones[0])}</span> },
          { title: 'Risk', cell: (row) => (row.risk_rating ? <Status value={row.risk_rating} /> : 'Not set') },
          { title: 'Status', cell: (row) => <Status value={row.status} /> },
          { title: '', right: true, cell: (row) => <OpenLink to={`/staff/customers/${row.customer_id}`} /> },
        ]}
      />
    </Page>
  )
}
