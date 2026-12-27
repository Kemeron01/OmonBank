import type { Icon } from '@tabler/icons-react'
import type { ReactNode } from 'react'
import { Tile } from '@/components/ui/tile'
import type { Tone } from '@/components/ui/tones'
import { cn } from '@/lib/cn'

interface Props {
  title?: string
  icon?: Icon
  tone?: Tone
  action?: ReactNode
  className?: string
  children: ReactNode
}

export function Card({ title, icon, tone, action, className, children }: Props) {
  return (
    <section className={cn('flex min-w-0 flex-col gap-4 rounded-[20px] border bg-white p-5 shadow-card sm:p-6', className)}>
      {title && (
        <header className="flex min-h-7 flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 className="flex items-center gap-2.5 text-xl font-bold tracking-tight">
            {icon && <Tile icon={icon} tone={tone} size="sm" />}
            {title}
          </h2>
          {action}
        </header>
      )}
      {children}
    </section>
  )
}

/** Two columns on a computer, one on a phone. */
export function Columns({ children, side }: { children: ReactNode; side: ReactNode }) {
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_376px]">
      <div className="flex min-w-0 flex-col gap-6">{children}</div>
      <div className="flex min-w-0 flex-col gap-6">{side}</div>
    </div>
  )
}

/** Rows with a name on the left and a value on the right. */
export function Facts({ rows }: { rows: [name: string, value: ReactNode][] }) {
  return (
    <dl>
      {rows.map(([name, value]) => (
        <div key={name} className="flex min-h-[42px] items-center justify-between gap-6 py-1.5">
          <dt className="shrink-0 text-[14px] text-muted">{name}</dt>
          <dd className="min-w-0 text-right font-semibold break-words">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** A line of a list: icon, two lines of text and something on the right. */
export function Item({ lead, title, text, children }: { lead?: ReactNode; title: ReactNode; text?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 py-3.5">
      {lead}
      <div className="min-w-0 flex-1">
        <div className="font-semibold break-words">{title}</div>
        {text && <div className="text-[14px] leading-5 text-muted">{text}</div>}
      </div>
      {children}
    </div>
  )
}

export function List({ children }: { children: ReactNode }) {
  return <div className="-my-3.5 divide-y">{children}</div>
}

export function BigAmount({ name, value, unit }: { name: string; value: string; unit?: string }) {
  return (
    <div>
      <div className="text-[14px] font-medium text-muted">{name}</div>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
        <span className="text-[26px] leading-[34px] font-bold tracking-tight">{value}</span>
        {unit && <span className="text-[14px] font-medium text-muted">{unit}</span>}
      </div>
    </div>
  )
}
