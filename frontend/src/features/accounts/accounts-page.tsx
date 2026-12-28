import { IconArrowsExchange, IconArrowUpRight, IconHistory, IconPlus, IconSend2, IconWallet } from '@tabler/icons-react'
import { Link } from 'react-router'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Empty, Loaded } from '@/components/ui/state'
import { Status } from '@/components/ui/status'
import { Tile } from '@/components/ui/tile'
import { currencyLook, useAccounts } from '@/features/accounts/account'
import { cn } from '@/lib/cn'
import { formatAccount, formatAmount, formatMoney, label, shortAccount } from '@/lib/format'
import type { Bank } from '@/types/bank'

// accounts page
export function AccountsPage() {
  const accounts = useAccounts()
  return (
    <Page
      title="Accounts"
      actions={
        <>
          <Button asChild variant="outline"><Link to="/accounts/new"><IconPlus />Open an account</Link></Button>
          <Button asChild><Link to="/transfers/new"><IconArrowUpRight />New transfer</Link></Button>
        </>
      }
    >
      <Loaded query={accounts}>
        {(list) =>
          list.length === 0 ? (
            <Card>
              <Empty icon={IconWallet} title="No accounts yet" text="Open your first account to receive money, order a card and make transfers.">
                <Button asChild><Link to="/accounts/new"><IconPlus />Open an account</Link></Button>
              </Empty>
            </Card>
          ) : (
            <div className="grid gap-6 md:grid-cols-2">{list.map((account) => <AccountCard key={account.account_no} account={account} />)}</div>
          )
        }
      </Loaded>
    </Page>
  )
}

// account card
function AccountCard({ account }: { account: Bank['Account'] }) {
  const { currency_code: currency, account_no: no } = account
  return (
    <Card>
      <div className="flex items-center gap-3">
        <Tile {...currencyLook(currency)} />
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{label(account.type)} account</h2>
          <div className="text-[13px] leading-[18px] text-muted" title={formatAccount(no)}>{currency} {shortAccount(no)}</div>
        </div>
        <Status value={account.status} />
      </div>
      <div>
        <div className="text-[14px] text-muted">Available balance</div>
        <div className="mt-1 text-[30px] leading-10 font-bold tracking-[-0.03em]">
          {formatAmount(account.available_balance, currency)} <span className="text-[14px] font-medium tracking-normal text-muted">{currency}</span>
        </div>
      </div>
      <dl className="flex gap-8">
        <div>
          <dt className="text-[13px] text-muted">Current balance</dt>
          <dd className="font-semibold">{formatMoney(account.current_balance, currency)}</dd>
        </div>
        <div className="border-l pl-8">
          <dt className="text-[13px] text-muted">On hold</dt>
          <dd className={cn('font-semibold', account.hold_balance > 0 && 'text-amber')}>{formatMoney(account.hold_balance, currency)}</dd>
        </div>
      </dl>
      <div className="text-[13px] text-muted">
        Account number <span className="font-semibold text-body tabular-nums select-all">{formatAccount(no)}</span>
      </div>
      <div className="mt-auto grid grid-cols-2 gap-2.5 border-t pt-4 sm:grid-cols-3">
        {account.status === 'active' && (
          <>
            <Button asChild variant="soft" size="sm" className="px-2"><Link to={`/transfers/new?from=${no}`}><IconSend2 />Transfer</Link></Button>
            <Button asChild variant="soft" size="sm" className="px-2"><Link to={`/exchange?from=${no}`}><IconArrowsExchange />Exchange</Link></Button>
          </>
        )}
        <Button asChild variant="outline" size="sm" className="px-2"><Link to={`/transactions?account=${no}`}><IconHistory />History</Link></Button>
      </div>
    </Card>
  )
}
