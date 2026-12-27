import type { Icon } from '@tabler/icons-react'
import { tones, type Tone } from '@/components/ui/tones'
import { cn } from '@/lib/cn'
import { initials } from '@/lib/format'

const sizes = {
  sm: 'size-7 rounded-lg [&_svg]:size-4',
  md: 'size-10 rounded-xl [&_svg]:size-5',
  lg: 'size-16 rounded-2xl [&_svg]:size-8',
}

export function Tile({ icon: Icon, tone = 'blue', size = 'md', round }: { icon: Icon; tone?: Tone; size?: keyof typeof sizes; round?: boolean }) {
  return (
    <span className={cn('grid shrink-0 place-items-center', tones[tone], sizes[size], round && 'rounded-full')}>
      <Icon stroke={1.9} aria-hidden />
    </span>
  )
}

const people: Tone[] = ['violet', 'green', 'blue', 'amber', 'red']

/** The color depends on the letters, so one person always has the same color. */
export function Avatar({ name, large }: { name: string; large?: boolean }) {
  const text = initials(name)
  const sum = [...text].reduce((total, letter) => total + letter.charCodeAt(0), 0)
  return (
    <span className={cn('grid shrink-0 place-items-center rounded-full text-[14px] font-semibold', large ? 'size-[50px]' : 'size-10', tones[people[sum % people.length]])} aria-hidden>
      {text}
    </span>
  )
}
