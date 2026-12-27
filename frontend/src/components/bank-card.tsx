import { brandGradient, Rings } from '@/components/brand'
import { Logo } from '@/components/logo'
import { cn } from '@/lib/cn'
import type { Bank } from '@/types/bank'

interface Props {
  card?: Bank['Card']
  holder?: string
  className?: string
}

/** The picture of a card. A frozen, blocked or expired card is pale. */
export function BankCard({ card, holder, className }: Props) {
  const usable = !card || card.status === 'active' || card.status === 'inactive'
  return (
    <div className={cn('relative aspect-[328/202] w-full max-w-[380px] overflow-hidden rounded-2xl p-[6.5%] text-white transition-[filter,opacity] duration-300', brandGradient, !usable && 'opacity-60 saturate-50', className)}>
      <Rings className="absolute inset-0 size-full" />
      <div className="relative flex h-full flex-col justify-between">
        <div className="flex items-center justify-between">
          <Logo light size="small" />
          <span className="text-[11px] font-bold tracking-[0.11em] uppercase">{card?.type ?? 'debit'}</span>
        </div>
        <div className="space-y-3">
          <div className="text-xl font-medium tracking-[0.06em]">••••&ensp;••••&ensp;••••&ensp;{card?.masked_number.slice(-4) ?? '9042'}</div>
          <div className="flex min-h-7 items-end justify-between gap-3">
            <span className="truncate text-[11px] font-bold tracking-[0.08em] uppercase">{holder}</span>
            <span className="text-[22px] leading-none font-extrabold italic">VISA</span>
          </div>
        </div>
      </div>
    </div>
  )
}
