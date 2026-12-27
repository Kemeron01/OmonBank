import {
  IconBan, IconBell, IconCalendarExclamation, IconCalendarTime, IconCalendarX, IconCash, IconChecks, IconChevronsDown, IconChevronsUp,
  IconCircleCheck, IconCircleHalf2, IconCircleMinus, IconCircleOff, IconCircleX, IconClockHour4, IconEqual, IconFolderOpen, IconGavel,
  IconHourglass, IconLock, IconPhoneCall, IconRosetteDiscountCheck, IconSend, IconShieldCheck, IconShieldX, IconSnowflake, IconWorldUpload,
  type Icon,
} from '@tabler/icons-react'
import { useState } from 'react'
import { tones, type Tone } from '@/components/ui/tones'
import { cn } from '@/lib/cn'
import { label } from '@/lib/format'

/** Every status of the API with its icon and color. */
const statuses: Record<string, [Icon, Tone, string?]> = {
  // transactions and payments
  pending: [IconClockHour4, 'amber'],
  held: [IconHourglass, 'amber', 'On hold'],
  completed: [IconChecks, 'green'],
  failed: [IconCircleX, 'red'],
  cancelled: [IconCircleX, 'red'],
  // customers, accounts, cards
  active: [IconCircleCheck, 'green'],
  inactive: [IconCircleOff, 'amber'],
  frozen: [IconSnowflake, 'amber'],
  blocked: [IconBan, 'red'],
  expired: [IconCalendarX, 'red'],
  closed: [IconLock, 'gray'],
  // applications and checks
  submitted: [IconSend, 'amber'],
  approved: [IconRosetteDiscountCheck, 'green'],
  rejected: [IconCircleMinus, 'red'],
  passed: [IconShieldCheck, 'green'],
  clear: [IconShieldCheck, 'green'],
  match: [IconShieldX, 'red'],
  published: [IconWorldUpload, 'green'],
  // loans
  upcoming: [IconCalendarTime, 'gray'],
  partly_paid: [IconCircleHalf2, 'amber'],
  paid: [IconCash, 'green'],
  overdue: [IconCalendarExclamation, 'red'],
  reminder: [IconBell, 'amber'],
  call: [IconPhoneCall, 'amber'],
  collections: [IconGavel, 'red'],
  // levels
  low: [IconChevronsDown, 'green'],
  medium: [IconEqual, 'amber'],
  high: [IconChevronsUp, 'red'],
  // investigation cases
  open: [IconFolderOpen, 'amber'],
  release: [IconChecks, 'green', 'Released'],
  block: [IconBan, 'red', 'Blocked'],
}

/** Moves only when the status changes, not when the page opens. */
export function Status({ value, text }: { value: string; text?: string }) {
  const [first] = useState(value)
  const [Icon, tone, name] = statuses[value] ?? [IconCircleOff, 'gray']
  return (
    <span key={value} className={cn('inline-flex h-[26px] items-center gap-1.5 rounded-full pr-2.5 pl-2 text-[12px] font-semibold whitespace-nowrap', tones[tone], value !== first && 'animate-in duration-200 ease-out fade-in-0 zoom-in-90')}>
      <Icon className="size-3.5" aria-hidden />
      {text ?? name ?? label(value)}
    </span>
  )
}
