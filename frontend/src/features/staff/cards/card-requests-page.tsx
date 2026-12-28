import { IconCheck, IconCreditCard, IconX } from '@tabler/icons-react'
import { useState } from 'react'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Filter } from '@/components/ui/filter'
import { Status } from '@/components/ui/status'
import { Lead } from '@/components/ui/table'
import { Tile } from '@/components/ui/tile'
import { CustomerLead } from '@/features/staff/customers/customer-lead'
import { PagedList } from '@/features/staff/list'
import { OpenLink } from '@/features/staff/open-link'
import { api } from '@/lib/api'
import { useAction } from '@/lib/data'
import { formatAccount, formatDateTime, label } from '@/lib/format'
import type { Bank } from '@/types/bank'

// requests page
export function CardRequestsPage() {
  const [status, setStatus] = useState<'' | Bank['RequestStatus']>('pending')
  const decide = useAction(({ id, decision }: { id: string; decision: 'approved' | 'rejected' }) => api(`/staff/card-requests/${id}/decision`, { method: 'POST', body: { decision } }), {
    success: (_, { decision }) => (decision === 'approved' ? 'The card is issued.' : 'The request is rejected.'),
  })
  return (
    <Page title="Card requests" text="An approved card is issued with the status inactive.">
      <Filter value={status} onChange={setStatus} options={[{ value: 'pending', title: 'Pending' }, { value: 'approved', title: 'Approved' }, { value: 'rejected', title: 'Rejected' }, { value: '', title: 'All' }]} />
      <PagedList<Bank['CardRequest']>
        path="/staff/card-requests"
        filters={{ status }}
        icon={IconCreditCard}
        empty="There are no requests with this status."
        rowKey={(row) => row.request_id}
        columns={[
          { title: 'Request', cell: (row) => <Lead icon={<Tile icon={IconCreditCard} />} title={`${label(row.card_type)}, ${row.form}`} text={row.replaces_card_id ? `Replacement for the card No. ${row.replaces_card_id}` : 'New card'} /> },
          { title: 'Customer', cell: (row) => <CustomerLead id={row.customer_id} text={formatAccount(row.account_no)} /> },
          { title: 'Sent', cell: (row) => formatDateTime(row.requested_at) },
          {
            title: '',
            right: true,
            cell: (row) =>
              row.status === 'pending' ? (
                <span className="inline-flex gap-2">
                  <Button size="sm" variant="outline" disabled={decide.isPending} busy={decide.isPending && decide.variables.id === row.request_id && decide.variables.decision === 'rejected'} onClick={() => decide.mutate({ id: row.request_id, decision: 'rejected' })}><IconX />Reject</Button>
                  <Button size="sm" disabled={decide.isPending} busy={decide.isPending && decide.variables.id === row.request_id && decide.variables.decision === 'approved'} onClick={() => decide.mutate({ id: row.request_id, decision: 'approved' })}><IconCheck />Approve</Button>
                </span>
              ) : (
                <span className="inline-flex items-center gap-4"><Status value={row.status} />{row.card_id && <OpenLink to={`/staff/cards/${row.card_id}`} title="Card" />}</span>
              ),
          },
        ]}
      />
    </Page>
  )
}
