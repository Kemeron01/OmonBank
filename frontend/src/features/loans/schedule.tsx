import { IconCalendarEvent } from '@tabler/icons-react'
import { Card } from '@/components/ui/card'
import { Status } from '@/components/ui/status'
import { Table } from '@/components/ui/table'
import { formatDate, formatMoney } from '@/lib/format'
import type { Bank } from '@/types/bank'

// payment schedule
export function Schedule({ loan }: { loan: Bank['LoanDetails'] }) {
  return (
    <Card title="Repayment schedule" icon={IconCalendarEvent}>
      <Table
        rows={loan.installments}
        rowKey={(row) => row.installment_no}
        columns={[
          { title: 'Due date', cell: (row) => <span className="text-[15px] font-semibold text-ink"><span className="mr-4 inline-block w-5 font-medium text-muted">{row.installment_no}</span>{formatDate(row.due_date)}</span> },
          { title: 'Amount due', right: true, cell: (row) => formatMoney(row.amount_due, loan.currency_code) },
          { title: 'Paid', right: true, cell: (row) => formatMoney(row.amount_paid, loan.currency_code) },
          { title: 'Status', right: true, cell: (row) => <Status value={row.status} /> },
        ]}
      />
      <p className="border-t pt-4 text-[14px] text-muted">Every monthly payment is the same. The late fee is added 5 days after the due date.</p>
    </Card>
  )
}
