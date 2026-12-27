import { cva, type VariantProps } from 'class-variance-authority'
import { Slot } from 'radix-ui'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/cn'

const button = cva(
  'inline-flex shrink-0 items-center justify-center gap-2.5 rounded-xl font-semibold whitespace-nowrap transition-[background-color,border-color,transform] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-[19px] [&_svg]:shrink-0',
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

type Props = ComponentProps<'button'> & VariantProps<typeof button> & { asChild?: boolean }

export function Button({ className, variant, size, full, asChild, type = 'button', ...props }: Props) {
  const Tag = asChild ? Slot.Root : 'button'
  return <Tag type={asChild ? undefined : type} className={cn(button({ variant, size, full }), className)} {...props} />
}
