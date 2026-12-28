import { IconAlertTriangle, IconCheck, IconShieldCheck, type Icon } from '@tabler/icons-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

const kinds = {
  info: { icon: IconShieldCheck, box: 'bg-blue-soft', text: 'text-blue' },
  warning: { icon: IconAlertTriangle, box: 'bg-amber-soft', text: 'text-amber' },
  success: { icon: IconCheck, box: 'bg-green-soft', text: 'text-green' },
  error: { icon: IconAlertTriangle, box: 'bg-red-soft', text: 'text-red' },
}

interface Props {
  kind?: keyof typeof kinds
  title: string
  icon?: Icon
  children?: ReactNode
}

// show note
export function Note({ kind = 'info', title, icon, children }: Props) {
  const { icon: standard, box, text } = kinds[kind]
  const Icon = icon ?? standard
  return (
    <div role={kind === 'error' ? 'alert' : undefined} className={cn('flex animate-in gap-3 rounded-xl p-4 duration-200 ease-out fade-in-0 slide-in-from-top-1', box)}>
      <Icon className={cn('size-5 shrink-0', text)} aria-hidden />
      <div className="min-w-0 text-[14px] leading-5">
        <div className={cn('font-semibold', text)}>{title}</div>
        {children && <div className="mt-1 text-body">{children}</div>}
      </div>
    </div>
  )
}
