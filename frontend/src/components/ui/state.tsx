import type { UseQueryResult } from '@tanstack/react-query'
import { IconCloudOff, IconError404, IconInbox, IconLock, type Icon } from '@tabler/icons-react'
import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Tile } from '@/components/ui/tile'
import type { Tone } from '@/components/ui/tones'
import type { ApiError } from '@/lib/api'
import { cn } from '@/lib/cn'

interface EmptyProps {
  icon?: Icon
  tone?: Tone
  title: string
  text?: string
  children?: ReactNode
}

export function Empty({ icon = IconInbox, tone = 'blue', title, text, children }: EmptyProps) {
  return (
    <div className="flex animate-in flex-col items-center gap-4 px-4 py-12 text-center duration-200 ease-out fade-in-0 zoom-in-95">
      <Tile icon={icon} tone={tone} size="lg" />
      <div>
        <div className="text-xl font-bold tracking-tight">{title}</div>
        {text && <p className="mx-auto mt-2 max-w-md text-muted">{text}</p>}
      </div>
      {children}
    </div>
  )
}

export function Failure({ error, retry }: { error: ApiError; retry?: () => void }) {
  if (error.status === 403) return <Empty icon={IconLock} tone="amber" title="You do not have access to this section" text={error.message} />
  if (error.status === 404) return <Empty icon={IconError404} tone="amber" title="Not found" text="It does not exist or belongs to somebody else." />
  return (
    <Empty icon={IconCloudOff} tone="red" title="Could not load the data" text={error.message}>
      {retry && <Button variant="outline" onClick={retry}>Try again</Button>}
    </Empty>
  )
}

export function Loading({ lines = 3 }: { lines?: number }) {
  return (
    <div role="status" aria-label="Loading" className="flex animate-in flex-col gap-4 py-2 delay-150 duration-300 fill-mode-backwards fade-in-0">
      {Array.from({ length: lines }, (_, index) => (
        <div key={index} className="h-11 animate-pulse rounded-xl bg-canvas" />
      ))}
    </div>
  )
}

interface LoadedProps<T> {
  query: UseQueryResult<T, ApiError>
  lines?: number
  children: (data: T) => ReactNode
}

/** Shows a skeleton, an error or the data. Data that is already in memory appears without an animation. */
export function Loaded<T>({ query, lines, children }: LoadedProps<T>) {
  const [ready] = useState(query.data !== undefined)
  if (query.data !== undefined) {
    return <div className={cn('flex min-w-0 flex-col gap-[inherit]', !ready && 'animate-in duration-200 ease-out fade-in-0')}>{children(query.data)}</div>
  }
  if (query.error) return <Failure error={query.error} retry={() => void query.refetch()} />
  return <Loading lines={lines} />
}
