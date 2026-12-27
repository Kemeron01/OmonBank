import { IconCheck, IconChevronDown, type Icon } from '@tabler/icons-react'
import { Select as RadixSelect, Switch as RadixSwitch } from 'radix-ui'
import { useId, type ComponentProps, type ReactNode } from 'react'
import { Tile } from '@/components/ui/tile'
import { cn } from '@/lib/cn'

const box = 'flex w-full min-w-0 items-center gap-3 rounded-xl border bg-white px-4 text-left transition-colors focus-within:border-blue hover:border-[#c6d0e0]'

function Label({ id, text, error, hint, children }: { id: string; text: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={id} className="text-[14px] leading-5 font-semibold text-body">
        {text}
      </label>
      {children}
      {error ? (
        <p id={`${id}-text`} role="alert" className="animate-in text-[13px] leading-[18px] font-medium text-red duration-200 ease-out fade-in-0 slide-in-from-top-1">{error}</p>
      ) : (
        hint && <p id={`${id}-text`} className="text-[13px] leading-[18px] text-muted">{hint}</p>
      )}
    </div>
  )
}

interface FieldProps extends Omit<ComponentProps<'input'>, 'onChange' | 'value'> {
  label: string
  value: string
  onChange?: (value: string) => void
  error?: string
  hint?: string
  icon?: Icon
  suffix?: string
}

export function Field({ label, value, onChange, error, hint, icon: Icon, suffix, ...input }: FieldProps) {
  const id = useId()
  return (
    <Label id={id} text={label} error={error} hint={hint}>
      <div className={cn(box, 'h-[54px]', error && 'border-red', (input.disabled || input.readOnly) && 'bg-canvas')}>
        {Icon && <Icon className="size-5 shrink-0 text-muted" aria-hidden />}
        <input
          id={id}
          value={value}
          onChange={(event) => onChange?.(event.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error || hint ? `${id}-text` : undefined}
          className="h-full w-full min-w-0 bg-transparent text-base font-semibold outline-none placeholder:font-medium placeholder:text-muted/70 disabled:text-muted"
          {...input}
        />
        {suffix && <span className="shrink-0 text-[14px] font-medium text-muted">{suffix}</span>}
      </div>
    </Label>
  )
}

export interface Choice {
  value: string
  title: string
  text?: string
  icon?: Icon
}

interface SelectProps {
  label: string
  value: string
  onChange: (value: string) => void
  choices: Choice[]
  placeholder?: string
  error?: string
  hint?: string
}

export function SelectField({ label, value, onChange, choices, placeholder = 'Choose', error, hint }: SelectProps) {
  const id = useId()
  const chosen = choices.find((choice) => choice.value === value)
  return (
    <Label id={id} text={label} error={error} hint={hint}>
      <RadixSelect.Root value={value} onValueChange={onChange} disabled={choices.length === 0}>
        <RadixSelect.Trigger id={id} aria-invalid={Boolean(error)} className={cn('group', box, chosen?.text ? 'min-h-[76px]' : 'h-[54px]', error && 'border-red', 'disabled:bg-canvas')}>
          {chosen ? <ChoiceView choice={chosen} /> : <span className="flex-1 text-left text-base font-medium text-muted">{placeholder}</span>}
          <IconChevronDown className="size-[18px] shrink-0 text-muted transition-transform duration-150 ease-out group-data-[state=open]:rotate-180" aria-hidden />
        </RadixSelect.Trigger>
        <RadixSelect.Portal>
          <RadixSelect.Content
            position="popper"
            sideOffset={6}
            className="z-50 max-h-(--radix-select-content-available-height) origin-(--radix-select-content-transform-origin) w-(--radix-select-trigger-width) overflow-hidden rounded-xl border bg-white p-1.5 shadow-dialog duration-150 ease-out data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-1 data-[side=top]:slide-in-from-bottom-1"
          >
            <RadixSelect.Viewport>
              {choices.map((choice) => (
                <RadixSelect.Item key={choice.value} value={choice.value} textValue={choice.title} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 outline-none data-[highlighted]:bg-canvas">
                  <ChoiceView choice={choice} />
                  <RadixSelect.ItemIndicator>
                    <IconCheck className="size-[18px] text-blue" />
                  </RadixSelect.ItemIndicator>
                </RadixSelect.Item>
              ))}
            </RadixSelect.Viewport>
          </RadixSelect.Content>
        </RadixSelect.Portal>
      </RadixSelect.Root>
    </Label>
  )
}

function ChoiceView({ choice }: { choice: Choice }) {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-3">
      {choice.icon && <Tile icon={choice.icon} />}
      <span className="min-w-0">
        <span className="block truncate font-semibold">{choice.title}</span>
        {choice.text && <span className="block truncate text-[14px] leading-5 text-muted">{choice.text}</span>}
      </span>
    </span>
  )
}

interface OptionsProps<T extends string> {
  label: string
  value: T
  onChange: (value: T) => void
  options: { value: T; title: string; text?: string; icon: Icon }[]
}

/** Large radio buttons in two columns. */
export function Options<T extends string>({ label, value, onChange, options }: OptionsProps<T>) {
  const name = useId()
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-[14px] leading-5 font-semibold text-body">{label}</legend>
      <div className="grid gap-4 sm:grid-cols-2">
        {options.map((option) => {
          const on = option.value === value
          return (
            <label
              key={option.value}
              className={cn(
                'flex cursor-pointer items-center gap-3 rounded-xl border p-4 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue',
                on ? 'border-blue bg-blue-soft' : 'bg-white hover:bg-canvas',
              )}
            >
              <input type="radio" name={name} className="sr-only" checked={on} onChange={() => onChange(option.value)} />
              <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl transition-colors', on ? 'bg-white text-blue' : 'bg-canvas text-muted')}>
                <option.icon className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{option.title}</span>
                {option.text && <span className="block text-[14px] leading-5 text-muted">{option.text}</span>}
              </span>
              {on && <IconCheck className="size-[19px] shrink-0 animate-in text-blue duration-150 ease-out fade-in-0 zoom-in-75" aria-hidden />}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

export function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <RadixSwitch.Root aria-label={label} checked={checked} onCheckedChange={onChange} className="h-7 w-12 shrink-0 rounded-full bg-line p-[3px] transition-colors data-[state=checked]:bg-blue">
      <RadixSwitch.Thumb className="block size-[22px] rounded-full bg-white shadow-sm transition-transform duration-200 ease-out data-[state=checked]:translate-x-5" />
    </RadixSwitch.Root>
  )
}

/** Fields side by side; one under another on a phone. */
export function Pair({ children }: { children: ReactNode }) {
  return <div className="grid items-start gap-4 sm:grid-cols-2">{children}</div>
}

/** Buttons at the end of a form. */
export function Actions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-5">{children}</div>
}
