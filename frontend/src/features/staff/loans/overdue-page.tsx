import { IconAlertTriangle, IconArrowRight, IconPhoneCall } from '@tabler/icons-react'
import { useState } from 'react'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Filter } from '@/components/ui/filter'
import { Note } from '@/components/ui/note'
import { Status } from '@/components/ui/status'
import { CustomerLead } from '@/features/staff/customers/customer-lead'
import { PagedList } from '@/features/staff/list'
import { OpenLink } from '@/features/staff/open-link'
import { api } from '@/lib/api'
import { useAction } from '@/lib/data'
import { formatDate } from '@/lib/format'
import type { Bank } from '@/types/bank'

type Stage = Bank['DelinquencyCase']['stage']

// overdue page
export function OverduePage() {
  const [stage, setStage] = useState<'' | Stage>('')
  const move = useAction(({ id, next }: { id: string; next: Stage }) => api(`/staff/delinquency-cases/${id}`, { method: 'PATCH', body: { stage: next } }), { success: 'The case is moved.' })
  return (
    <Page title="Overdue loans" text="Cases open 5 days after a missed payment.">
      <Filter value={stage} onChange={setStage} options={[{ value: '', title: 'All' }, { value: 'reminder', title: 'Reminder' }, { value: 'call', title: 'Call' }, { value: 'collections', title: 'Collections' }]} />
      <PagedList<Bank['DelinquencyCase']>
        path="/staff/delinquency-cases"
        filters={{ stage }}
        icon={IconAlertTriangle}
        empty="No loan is overdue now."
        rowKey={(row) => row.delinquency_id}
        columns={[
          { title: 'Customer', cell: (row) => <CustomerLead id={row.customer_id} text={`Case No. ${row.delinquency_id}`} /> },
          { title: 'Loan', cell: (row) => <OpenLink to={`/staff/loans/${row.loan_id}`} title={`No. ${row.loan_id}`} /> },
          { title: 'Opened', cell: (row) => formatDate(row.opened_at) },
          { title: 'Days overdue', right: true, cell: (row) => row.days_overdue },
          { title: 'Stage', cell: (row) => <Status value={row.stage} /> },
          {
            title: '',
            right: true,
            cell: (row) => {
              if (row.stage === 'collections') return null
              const next = row.stage === 'reminder' ? 'call' : 'collections'
              return <Button size="sm" variant="outline" disabled={move.isPending} busy={move.isPending && move.variables.id === row.delinquency_id} onClick={() => move.mutate({ id: row.delinquency_id, next })}>{next === 'call' ? <IconPhoneCall /> : <IconArrowRight />}{next === 'call' ? 'Move to call' : 'To collections'}</Button>
            },
          },
        ]}
      />
      <Note title="A case closes by itself">It happens when the customer pays everything that is overdue.</Note>
    </Page>
  )
}
