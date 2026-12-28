import { cn } from '@/lib/cn'

interface Props<T extends string> {
  value: T
  onChange: (value: T) => void
  options: { value: T; title: string }[]
}

// list filter
export function Filter<T extends string>({ value, onChange, options }: Props<T>) {
  return (
    <div role="group" aria-label="Filter" className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(
            'h-[38px] rounded-full border px-4 text-[14px] transition-[background-color,border-color,color,scale] duration-150 ease-out active:scale-[0.97]',
            option.value === value ? 'border-blue bg-blue-soft font-semibold text-blue' : 'bg-white font-medium text-body hover:bg-canvas',
          )}
        >
          {option.title}
        </button>
      ))}
    </div>
  )
}
