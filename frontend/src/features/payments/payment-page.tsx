import { IconArrowLeft, IconCheck, IconHourglass, IconX, type Icon } from '@tabler/icons-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Card, Facts } from '@/components/ui/card'
import { Confirm } from '@/components/ui/dialog'
import { Note } from '@/components/ui/note'
import { Loaded } from '@/components/ui/state'
import { Status } from '@/components/ui/status'
import { Tile } from '@/components/ui/tile'
import type { Tone } from '@/components/ui/tones'
import { accountName, useAccounts } from '@/features/accounts/account'
import { api } from '@/lib/api'
import { useAction, useApi } from '@/lib/data'
import { formatAccount, formatDateTime, formatMoney } from '@/lib/format'
import type { Bank } from '@/types/bank'

const results: Record<Bank['TransactionStatus'], [Icon, Tone, title: string, text: string]> = {
  completed: [IconCheck, 'green', 'Transfer completed', 'The money is already sent.'],
  held: [IconHourglass, 'amber', 'The bank is checking this transfer', 'The money is reserved but not sent yet. An employee will release or stop the transfer.'],
  pending: [IconHourglass, 'amber', 'The transfer is waiting', 'The money is reserved but not sent yet.'],
  cancelled: [IconX, 'red', 'Transfer cancelled', 'The money is available on your account again.'],
  failed: [IconX, 'red', 'Transfer failed', 'The money stays on your account.'],
}

// payment page
export function PaymentPage() {
  const { id } = useParams()
  const payment = useApi<Bank['Payment']>(`/me/payments/${id}`)
  return <Page title="Transfer" back="/transfers"><Loaded query={payment}>{(data) => <Receipt payment={data} />}</Loaded></Page>
}

// show receipt
function Receipt({ payment }: { payment: Bank['Payment'] }) {
  const accounts = useAccounts()
  const [asking, setAsking] = useState(false)
  const from = accounts.data?.find((account) => account.account_no === payment.from_account_no)
  const [icon, tone, title, text] = results[payment.status]
  const waiting = payment.status === 'held' || payment.status === 'pending'
  const cancel = useAction(() => api(`/me/payments/${payment.payment_id}/cancel`, { method: 'POST' }), { success: 'The transfer is cancelled.', onDone: () => setAsking(false) })

  return (
    <Card className="mx-auto w-full max-w-[640px] animate-in gap-5 duration-300 ease-out fade-in-0 slide-in-from-bottom-2 sm:p-8">
      <div className="flex flex-col items-center gap-3 text-center">
        <span key={payment.status} className="animate-in delay-100 duration-300 ease-out fill-mode-backwards fade-in-0 zoom-in-75"><Tile icon={icon} tone={tone} size="lg" round /></span>
        <h2 className="text-[26px] leading-[34px] font-bold tracking-tight">{title}</h2>
        <p className="text-muted">{text}</p>
      </div>
      <div className="border-t pt-3">
        <Facts
          rows={[
            ['Amount', formatMoney(payment.amount, from?.currency_code ?? '')],
            ['To', <span key="to" className="tabular-nums">{formatAccount(payment.to_account_no)}</span>],
            ...(payment.bank_name ? [['Bank', payment.bank_name] as [string, string]] : []),
            ['From', from ? accountName(from) : formatAccount(payment.from_account_no)],
            ...(payment.purpose ? [['Purpose', payment.purpose] as [string, string]] : []),
            ['Date', formatDateTime(payment.created_at)],
            ['Payment', `No. ${payment.payment_id}`],
            ['Status', <Status key="status" value={payment.status} />],
          ]}
        />
      </div>
      {waiting && <Note kind="warning" title="You can cancel it while it waits">The reserved money becomes available again at once.</Note>}
      <div className="flex flex-wrap gap-3">
        {waiting && <Button variant="outline" onClick={() => setAsking(true)}><IconX />Cancel transfer</Button>}
        <Button asChild className="flex-1"><Link to="/"><IconArrowLeft />Back to overview</Link></Button>
      </div>
      <Confirm open={asking} onClose={() => setAsking(false)} title="Cancel this transfer?" text="The receiver will not get the money." action="Cancel transfer" busy={cancel.isPending} onConfirm={() => cancel.mutate()} />
    </Card>
  )
}
