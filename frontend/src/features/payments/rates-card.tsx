import { IconChartLine, IconHistory } from '@tabler/icons-react'
import type { ReactNode } from 'react'
import { Card } from '@/components/ui/card'
import { Loaded } from '@/components/ui/state'
import { tones } from '@/components/ui/tones'
import { currencyLook } from '@/features/accounts/account'
import { cn } from '@/lib/cn'
import { useApi } from '@/lib/data'
import { formatDateTime, formatRate } from '@/lib/format'
import type { Bank } from '@/types/bank'

// currency icon
export function CurrencyMark({ currency }: { currency: string }) {
  const { icon: Icon, tone } = currencyLook(currency)
  return <span className={cn('grid size-8 shrink-0 place-items-center rounded-full', tones[tone])}><Icon className="size-[18px]" aria-hidden /></span>
}

// rates card
export function RatesCard({ action }: { action?: ReactNode }) {
  const rates = useApi<Bank['ExchangeRate'][]>('/exchange-rates')
  return (
    <Card title="Exchange rates" icon={IconChartLine} action={action}>
      <Loaded query={rates}>
        {(list) =>
          list.length === 0 ? <p className="text-muted">There are no rates now.</p> : (
            <>
              <table className="w-full text-[14px] font-medium">
                <thead className="text-[13px] text-muted">
                  <tr><th scope="col" className="pb-2 text-left font-medium">Currency, for UZS</th><th scope="col" className="pb-2 text-right font-medium">Bank buys</th><th scope="col" className="pb-2 text-right font-medium">Bank sells</th></tr>
                </thead>
                <tbody>
                  {list.map((rate) => (
                    <tr key={rate.base_currency} className="h-[46px] border-t">
                      <td><span className="flex items-center gap-2.5 font-semibold"><CurrencyMark currency={rate.base_currency} />{rate.base_currency}</span></td>
                      <td className="text-right">{formatRate(rate.buy_rate)}</td>
                      <td className="text-right">{formatRate(rate.sell_rate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="flex items-center gap-2 border-t pt-4 text-[13px] text-muted">
                <IconHistory className="size-4" aria-hidden />
                Updated {formatDateTime(list.map((rate) => rate.valid_from).sort().at(-1)!)}
              </p>
            </>
          )
        }
      </Loaded>
    </Card>
  )
}
