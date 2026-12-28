import { IconFileDescription } from '@tabler/icons-react'
import { useState } from 'react'
import { Page } from '@/components/layout/page'
import { Filter } from '@/components/ui/filter'
import { Status } from '@/components/ui/status'
import { Lead } from '@/components/ui/table'
import { Tile } from '@/components/ui/tile'
import { PagedList } from '@/features/staff/list'
import { OpenLink } from '@/features/staff/open-link'
import type { Bank } from '@/types/bank'

// cases page
export function CasesPage() {
  const [status, setStatus] = useState<'' | 'open' | 'closed'>('open')
  return (
    <Page title="Investigation cases" text="Open and closed cases.">
      <Filter value={status} onChange={setStatus} options={[{ value: 'open', title: 'Open' }, { value: 'closed', title: 'Closed' }, { value: '', title: 'All' }]} />
      <PagedList<Bank['InvestigationCase']>
        path="/staff/investigation-cases"
        filters={{ status }}
        icon={IconFileDescription}
        empty="Open a case from the page with alerts."
        rowKey={(row) => row.case_id}
        columns={[
          { title: 'Case', cell: (row) => <Lead icon={<Tile icon={IconFileDescription} tone={row.status === 'open' ? 'amber' : 'gray'} />} title={`No. ${row.case_id}`} text={`${row.alerts.length} ${row.alerts.length === 1 ? 'alert' : 'alerts'}`} /> },
          { title: 'Opened by', cell: (row) => `Employee No. ${row.employee_id}` },
          { title: 'Status', cell: (row) => <Status value={row.status} /> },
          { title: 'Decision', cell: (row) => (row.decision ? <Status value={row.decision} /> : 'Not decided') },
          { title: '', right: true, cell: (row) => <OpenLink to={`/staff/cases/${row.case_id}`} /> },
        ]}
      />
    </Page>
  )
}
