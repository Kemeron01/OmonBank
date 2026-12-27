import { IconLoader2 } from '@tabler/icons-react'
import { cva, type VariantProps } from 'class-variance-authority'
import { Slot } from 'radix-ui'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/cn'

const button = cva(
  'inline-flex shrink-0 items-center justify-center gap-2.5 rounded-xl font-semibold whitespace-nowrap transition-[background-color,border-color,color,opacity,scale] duration-150 ease-out active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-[19px] [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-blue text-white hover:bg-blue-dark',
        soft: 'bg-blue-soft text-blue hover:bg-[#dbe5ff]',
        outline: 'border bg-white text-ink hover:border-[#c6d0e0] hover:bg-canvas',
        link: 'h-auto! gap-1.5! rounded-md! p-0! text-[14px] text-blue hover:text-blue-dark [&_svg]:size-4!',
      },
      size: { md: 'h-[46px] px-5', sm: 'h-10 px-4 text-[14px]' },
      full: { true: 'w-full' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
)

type Props = ComponentProps<'button'> & VariantProps<typeof button> & {
  asChild?: boolean
  /** The request is running: the icon becomes a spinner and the button cannot be pressed. */
  busy?: boolean
}

export function Button({ className, variant, size, full, asChild, busy, disabled, type = 'button', children, ...props }: Props) {
  const look = cn(button({ variant, size, full }), busy && '[&_svg:not(.animate-spin)]:hidden', className)
  if (asChild) return <Slot.Root className={look} {...props}>{children}</Slot.Root>
  return (
    <button type={type} disabled={disabled || busy} aria-busy={busy || undefined} className={look} {...props}>
      {busy && <IconLoader2 className="animate-spin" aria-hidden />}
      {children}
    </button>
  )
}
