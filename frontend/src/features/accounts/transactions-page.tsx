import { IconArrowUpRight, IconHistory } from '@tabler/icons-react'
import { Link, useSearchParams } from 'react-router'
import { DateField } from '@/components/ui/date-field'
import { Page } from '@/components/layout/page'
import { PAGE_SIZE, Pager } from '@/components/pager'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { SelectField } from '@/components/ui/field'
import { Filter } from '@/components/ui/filter'
import { Empty, Loaded } from '@/components/ui/state'
import { accountChoice, useAccounts } from '@/features/accounts/account'
import { transactionTypes } from '@/features/accounts/transaction-look'
import { TransactionTable } from '@/features/accounts/transaction-table'
import { query } from '@/lib/api'
import { useApi } from '@/lib/data'
import type { Bank } from '@/types/bank'

export function TransactionsPage() {
  const accounts = useAccounts()
  // The filters live in the address, so the Back button and links keep them.
  const [params, setParams] = useSearchParams()
  const get = (name: string) => params.get(name) ?? ''
  const set = (changes: Record<string, string>) => setParams((old) => new URLSearchParams([...Object.entries({ ...Object.fromEntries(old), offset: '', ...changes })].filter(([, value]) => value)), { replace: true })

  const no = get('account') || accounts.data?.[0]?.account_no
  const offset = Number(get('offset')) || 0
  const history = useApi<Bank['TransactionPage']>(no ? `/me/accounts/${no}/transactions${query({ type: get('type'), from: get('from'), to: get('to'), limit: PAGE_SIZE, offset: offset || undefined })}` : null)

  return (
    <Page title="Transactions" actions={<Button asChild><Link to="/transfers/new"><IconArrowUpRight />New transfer</Link></Button>}>
      <Loaded query={accounts}>
        {(list) =>
          list.length === 0 ? (
            <Card>
              <Empty icon={IconHistory} title="No transactions yet" text="They appear here after you open an account.">
                <Button asChild><Link to="/accounts/new">Open an account</Link></Button>
              </Empty>
            </Card>
          ) : (
            <>
              <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_200px_200px]">
                <SelectField label="Account" value={no!} onChange={(account) => set({ account })} choices={list.map(accountChoice)} />
                <DateField label="From" value={get('from')} max={get('to') || undefined} onChange={(from) => set({ from })} />
                <DateField label="To" value={get('to')} min={get('from') || undefined} onChange={(to) => set({ to })} />
              </div>
              <Filter value={get('type')} onChange={(type) => set({ type })} options={[{ value: '', title: 'All' }, ...transactionTypes]} />
              <Card>
                <Loaded query={history} lines={5}>
                  {(page) =>
                    page.items.length === 0 ? (
                      <Empty icon={IconHistory} title="Nothing found" text="There are no operations with these filters." />
                    ) : (
                      <>
                        <TransactionTable rows={page.items} />
                        <Pager offset={offset} total={page.total} onChange={(next) => set({ offset: next ? String(next) : '' })} />
                        <p className="border-t pt-4 text-[14px] text-muted">Amounts on hold reduce your available balance. Cancelled payments have no effect.</p>
                      </>
                    )
                  }
                </Loaded>
              </Card>
            </>
          )
        }
      </Loaded>
    </Page>
  )
}
