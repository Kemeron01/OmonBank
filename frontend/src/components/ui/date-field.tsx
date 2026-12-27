import { IconCalendarEvent } from '@tabler/icons-react'
import { Popover } from 'radix-ui'
import { useEffect, useId, useRef, useState } from 'react'
import { Calendar } from '@/components/ui/calendar'
import { maskDate, toDate, toIso, toText } from '@/components/ui/date-text'
import { fieldBox, FieldLabel } from '@/components/ui/field'
import { useProblem } from '@/components/ui/use-problem'
import { cn } from '@/lib/cn'
import { formatDate, today } from '@/lib/format'

interface Props {
  label: string
  /** "2001-05-14" or "" */
  value: string
  onChange: (value: string) => void
  min?: string
  max?: string
  required?: boolean
  disabled?: boolean
  error?: string
  hint?: string
}

/** A date can be typed or chosen in the calendar. */
export function DateField({ label, value, onChange, min, max, required, disabled, error: refused, hint }: Props) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  // A date that is not finished yet lives here, the form gets only whole dates.
  const [draft, setDraft] = useState<string | null>(null)
  const [active, setActive] = useState(false)
  const text = draft ?? (active || !value ? toText(value) : formatDate(value))

  const wrong = !text ? '' : !value ? 'Enter a date like 14/05/2001.' : min && value < min ? `Choose ${formatDate(min)} or later.` : max && value > max ? `Choose ${formatDate(max)} or earlier.` : ''
  useEffect(() => input.current?.setCustomValidity(wrong), [wrong])
  const { problem, onInvalid } = useProblem(value || (draft ?? ''))
  const error = problem ?? refused

  function choose(iso: string) {
    setDraft(null)
    onChange(iso)
    setOpen(false)
    input.current?.focus()
  }

  const day = today()
  return (
    <FieldLabel id={id} text={label} error={error} hint={hint}>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Anchor asChild>
          <div ref={box} className={cn(fieldBox, 'h-[54px] gap-1.5 pl-2', error && 'border-red', disabled && 'bg-canvas')}>
            <Popover.Trigger type="button" disabled={disabled} aria-label={`Open the calendar: ${label}`} className="grid size-10 shrink-0 place-items-center rounded-[10px] text-muted transition-colors enabled:hover:bg-canvas enabled:hover:text-blue data-[state=open]:text-blue">
              <IconCalendarEvent className="size-5" aria-hidden />
            </Popover.Trigger>
            <input
              ref={input}
              id={id}
              value={text}
              onInvalid={onInvalid}
              required={required}
              disabled={disabled}
              inputMode="numeric"
              autoComplete="off"
              placeholder="dd/mm/yyyy"
              aria-invalid={Boolean(error)}
              aria-describedby={error || hint ? `${id}-text` : undefined}
              onFocus={() => setActive(true)}
              onBlur={() => setActive(false)}
              onClick={() => setOpen(true)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown') { event.preventDefault(); setOpen(true) }
                if (event.key === 'Tab' || event.key === 'Enter') setOpen(false)
              }}
              onChange={(event) => {
                const next = maskDate(event.target.value)
                const iso = toIso(next)
                setDraft(iso ? null : next)
                onChange(iso)
              }}
              className="h-full w-full min-w-0 bg-transparent text-base font-semibold outline-none placeholder:font-medium placeholder:text-muted/70 disabled:text-muted"
            />
          </div>
        </Popover.Anchor>
        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={6}
            collisionPadding={12}
            aria-label={`Calendar: ${label}`}
            onOpenAutoFocus={(event) => event.preventDefault()}
            onCloseAutoFocus={(event) => {
              // Tab and Enter already know where to go, only a closed calendar gives the cursor back.
              event.preventDefault()
              if (document.activeElement === document.body) input.current?.focus()
            }}
            onInteractOutside={(event) => box.current?.contains(event.target as Node) && event.preventDefault()}
            className="z-50 origin-(--radix-popover-content-transform-origin) rounded-2xl border bg-white p-4 shadow-dialog duration-150 ease-out data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
          >
            {/* The key moves the calendar to a date that was just typed. */}
            <Calendar key={value} selected={toDate(value)} min={toDate(min)} max={toDate(max)} onSelect={(date) => choose(date.toLocaleDateString('sv'))} />
            <div className="mt-3 flex justify-between px-2 text-[14px] font-semibold">
              <button type="button" onClick={() => choose('')} className="rounded text-muted transition-colors hover:text-ink">Clear</button>
              {(!min || day >= min) && (!max || day <= max) && <button type="button" onClick={() => choose(day)} className="rounded text-blue transition-colors hover:text-blue-dark">Today</button>}
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </FieldLabel>
  )
}
