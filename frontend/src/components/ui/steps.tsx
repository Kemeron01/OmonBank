import { IconCheck } from '@tabler/icons-react'
import { Fragment } from 'react'
import { cn } from '@/lib/cn'

// show steps
export function Steps({ names, current }: { names: string[]; current: number }) {
  return (
    <ol className="flex items-center gap-3 rounded-2xl border bg-white px-4 py-3.5 sm:gap-4 sm:px-6">
      {names.map((name, index) => {
        const done = index < current
        const now = index === current
        return (
          <Fragment key={name}>
            {index > 0 && <li aria-hidden className={cn('h-0.5 min-w-3 flex-1 rounded transition-colors duration-300', index <= current ? 'bg-blue' : 'bg-line')} />}
            <li aria-current={now ? 'step' : undefined} className={cn('flex items-center gap-2.5 font-semibold transition-colors duration-300', done ? 'text-green' : now ? 'text-blue' : 'text-muted')}>
              <span className={cn('grid size-[26px] shrink-0 place-items-center rounded-full text-[14px] transition-colors duration-300', done ? 'bg-green-soft' : now ? 'bg-blue text-white' : 'bg-canvas')}>
                {done ? <IconCheck className="size-4 animate-in duration-200 ease-out fade-in-0 zoom-in-75" aria-label="Done" /> : index + 1}
              </span>
              <span className={cn(!now && 'hidden md:inline')}>{name}</span>
            </li>
          </Fragment>
        )
      })}
    </ol>
  )
}
