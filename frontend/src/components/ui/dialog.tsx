import { Dialog as Radix } from 'radix-ui'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'

interface Props {
  open: boolean
  onClose: () => void
  title: string
  text?: string
  children: ReactNode
}

export function Dialog({ open, onClose, title, text, children }: Props) {
  return (
    <Radix.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Radix.Portal>
        <Radix.Overlay className="fixed inset-0 z-40 bg-ink/45 duration-200 ease-out data-[state=closed]:duration-150 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Radix.Content
          aria-describedby={text ? undefined : ''}
          className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-32px)] w-[calc(100vw-32px)] max-w-[480px] -translate-x-1/2 -translate-y-1/2 flex-col gap-5 overflow-y-auto overscroll-none rounded-[20px] bg-white p-6 shadow-dialog duration-200 ease-out data-[state=closed]:duration-150 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 sm:p-8"
        >
          <div>
            <Radix.Title className="text-xl font-bold tracking-tight">{title}</Radix.Title>
            {text && <Radix.Description className="mt-2 text-muted">{text}</Radix.Description>}
          </div>
          {children}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  )
}

interface ConfirmProps extends Omit<Props, 'children'> {
  action: string
  busy?: boolean
  onConfirm: () => void
}

/** Asks before something that cannot be undone. */
export function Confirm({ action, busy, onConfirm, onClose, ...props }: ConfirmProps) {
  return (
    <Dialog onClose={onClose} {...props}>
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={onConfirm} busy={busy}>{action}</Button>
      </div>
    </Dialog>
  )
}
