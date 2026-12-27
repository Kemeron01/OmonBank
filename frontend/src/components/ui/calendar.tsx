import { IconChevronDown, IconChevronLeft, IconChevronRight } from '@tabler/icons-react'
import { useState, type ReactNode } from 'react'
import { DayPicker } from 'react-day-picker'
import { enGB } from 'react-day-picker/locale'
import { cn } from '@/lib/cn'

const YEARS = 12
const monthNames = Array.from({ length: 12 }, (_, month) => new Date(2000, month).toLocaleString('en', { month: 'short' }))

interface Props {
  selected?: Date
  onSelect: (day: Date) => void
  min?: Date
  max?: Date
}

/** The calendar from Figma. A click on the title goes to the years, so a birth date takes a few clicks. */
export function Calendar({ selected, onSelect, min, max }: Props) {
  const [now] = useState(() => new Date())
  const [month, setMonth] = useState(selected ?? (max && max < now ? max : min && min > now ? min : now))
  const [view, setView] = useState<'days' | 'months' | 'years'>('days')
  const year = month.getFullYear()
  const firstYear = year - (year % YEARS)

  const step = { days: 1, months: 12, years: 12 * YEARS }[view]
  const move = (months: number) => setMonth(new Date(year, month.getMonth() + months))
  const title = { days: month.toLocaleString('en', { month: 'long', year: 'numeric' }), months: String(year), years: `${firstYear} – ${firstYear + YEARS - 1}` }[view]
  const outside = (from: Date, to: Date) => Boolean((min && to < min) || (max && from > max))
  const before = { days: new Date(year, month.getMonth(), 0), months: new Date(year, 0, 0), years: new Date(firstYear, 0, 0) }[view]
  const after = { days: new Date(year, month.getMonth() + 1), months: new Date(year + 1, 0), years: new Date(firstYear + YEARS, 0) }[view]

  return (
    <div className="flex w-[280px] flex-col gap-3">
      <div className="flex h-9 items-center justify-between">
        <button type="button" onClick={() => setView(view === 'years' ? 'days' : 'years')} aria-live="polite" className="flex h-9 items-center gap-1.5 rounded-[10px] px-2 text-[15px] font-bold transition-colors hover:bg-canvas">
          {title}
          <IconChevronDown className={cn('size-[18px] transition-transform duration-150 ease-out', view !== 'days' && 'rotate-180')} aria-hidden />
        </button>
        <div className="flex gap-1">
          <Arrow label="Previous" disabled={Boolean(min && before < min)} onClick={() => move(-step)}><IconChevronLeft className="size-[18px]" /></Arrow>
          <Arrow label="Next" disabled={Boolean(max && after > max)} onClick={() => move(step)}><IconChevronRight className="size-[18px]" /></Arrow>
        </div>
      </div>

      <div key={view} className="animate-in duration-150 ease-out fade-in-0 zoom-in-95">
        {view === 'days' && (
          <DayPicker
            mode="single"
            required
            fixedWeeks
            showOutsideDays
            hideNavigation
            locale={enGB}
            month={month}
            onMonthChange={setMonth}
            selected={selected}
            onSelect={onSelect}
            disabled={[...(min ? [{ before: min }] : []), ...(max ? [{ after: max }] : [])]}
            classNames={{
              month_caption: 'sr-only',
              month_grid: 'w-full border-collapse',
              weekdays: 'flex',
              weekday: 'grid h-7 w-10 place-items-center text-[12px] font-medium text-muted',
              week: 'mt-0.5 flex',
              day: 'group size-10 p-0',
              day_button: 'grid size-10 place-items-center rounded-[10px] text-[14px] font-medium text-body transition-colors hover:bg-blue-soft hover:text-blue disabled:pointer-events-none group-data-[disabled]:text-muted/35 group-data-[outside]:text-muted/60 group-data-[selected]:bg-blue! group-data-[selected]:font-bold group-data-[selected]:text-white! group-data-[today]:bg-canvas',
            }}
          />
        )}
        {view === 'months' && <Grid names={monthNames} current={selected?.getFullYear() === year ? selected.getMonth() : -1} isOff={(index) => outside(new Date(year, index), new Date(year, index + 1, 0))} onPick={(index) => { setMonth(new Date(year, index)); setView('days') }} />}
        {view === 'years' && <Grid names={Array.from({ length: YEARS }, (_, index) => String(firstYear + index))} current={(selected?.getFullYear() ?? 0) - firstYear} isOff={(index) => outside(new Date(firstYear + index, 0), new Date(firstYear + index, 11, 31))} onPick={(index) => { setMonth(new Date(firstYear + index, month.getMonth())); setView('months') }} />}
      </div>
    </div>
  )
}

function Arrow({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className="grid size-9 place-items-center rounded-[10px] text-body transition-colors hover:bg-canvas disabled:opacity-30">{children}</button>
}

function Grid({ names, current, isOff, onPick }: { names: string[]; current: number; isOff: (index: number) => boolean; onPick: (index: number) => void }) {
  return (
    <div className="grid grid-cols-3 gap-y-0.5">
      {names.map((name, index) => (
        <button key={name} type="button" disabled={isOff(index)} aria-pressed={index === current} onClick={() => onPick(index)} className={cn('h-[52px] rounded-[10px] text-[14px] transition-colors disabled:opacity-30', index === current ? 'bg-blue-soft font-bold text-blue' : 'font-medium text-body enabled:hover:bg-canvas')}>
          {name}
        </button>
      ))}
    </div>
  )
}
