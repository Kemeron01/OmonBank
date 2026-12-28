import { IconArrowUpRight, IconSend2, IconWorld } from '@tabler/icons-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Page } from '@/components/layout/page'
import { PAGE_SIZE, Pager } from '@/components/pager'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Filter } from '@/components/ui/filter'
import { Empty, Loaded } from '@/components/ui/state'
import { Status } from '@/components/ui/status'
import { Lead, Table } from '@/components/ui/table'
import { Tile } from '@/components/ui/tile'
import { useAccounts } from '@/features/accounts/account'
import { query } from '@/lib/api'
import { useApi } from '@/lib/data'
import { formatDateTime, formatMoney, shortAccount } from '@/lib/format'
import type { Bank } from '@/types/bank'

type Choice = '' | Bank['TransactionStatus']

// payments page
export function PaymentsPage() {
  const [status, setStatus] = useState<Choice>('')
  const [offset, setOffset] = useState(0)
  const accounts = useAccounts()
  const payments = useApi<Bank['PaymentPage']>(`/me/payments${query({ status, limit: PAGE_SIZE, offset: offset || undefined })}`)
  const currencyOf = (no: string) => accounts.data?.find((account) => account.account_no === no)?.currency_code ?? ''

  return (
    <Page title="Transfers" actions={<Button asChild><Link to="/transfers/new"><IconArrowUpRight />New transfer</Link></Button>}>
      <Filter
        value={status}
        onChange={(next) => { setStatus(next); setOffset(0) }}
        options={[{ value: '', title: 'All' }, { value: 'completed', title: 'Completed' }, { value: 'held', title: 'On hold' }, { value: 'cancelled', title: 'Cancelled' }]}
      />
      <Card title="My payments" icon={IconSend2}>
        <Loaded query={payments} lines={5}>
          {(page) =>
            page.items.length === 0 ? <Empty icon={IconSend2} title="No transfers here" text="Transfers that you send appear on this page." /> : (
              <>
                <Table
                  rows={page.items}
                  rowKey={(row) => row.payment_id}
                  columns={[
                    {
                      title: 'Recipient',
                      cell: (row) => (
                        <Lead
                          icon={<Tile icon={row.type === 'outer' ? IconWorld : IconArrowUpRight} tone={row.type === 'outer' ? 'blue' : 'violet'} round />}
                          title={row.bank_name || `Account ${shortAccount(row.to_account_no)}`}
                          text={`${row.purpose || (row.type === 'outer' ? 'To another bank' : 'Inside OmonBank')} • No. ${row.payment_id}`}
                        />
                      ),
                    },
                    { title: 'Date', cell: (row) => formatDateTime(row.created_at) },
                    { title: 'Status', cell: (row) => <Status value={row.status} /> },
                    { title: 'Amount', right: true, cell: (row) => formatMoney(row.amount, currencyOf(row.from_account_no)) },
                    { title: '', right: true, cell: (row) => <Button asChild variant="link"><Link to={`/transfers/${row.payment_id}`}>Open</Link></Button> },
                  ]}
                />
                <Pager offset={offset} total={page.total} onChange={setOffset} />
                <p className="border-t pt-4 text-[14px] text-muted">Only a pending payment or a payment on hold can be cancelled.</p>
              </>
            )
          }
        </Loaded>
      </Card>
    </Page>
  )
}
