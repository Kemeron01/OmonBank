import { useId } from 'react'
import { cn } from '@/lib/cn'

/** The gate from the logo with every line. public/favicon.svg repeats it. */
function Gate({ className }: { className?: string }) {
  const half = useId()
  return (
    <svg viewBox="0 0 340 394" fill="none" stroke="currentColor" strokeWidth={5} className={className} aria-hidden>
      <path d="M100 378H13.5V15.5H326.5V378H240L210.5 356.5H197.5V283C197.5 270 190 265 184.5 262L170 254L155.5 262C150 265 142.5 270 142.5 283V356.5H129.5Z" />
      <path d="M84.5 378V87.5H255.5V378" />
      {/* The gate is symmetric: this is the left half, the right one is its mirror. */}
      <g id={half}>
        <path d="M68.5 32V184.5L29.5 223V344.5M68.5 344.5V223L29.5 184.5V32H150.5L189.5 71.5H310.5" />
        <path d="M29.5 112C29.5 99 38 91 49 85.5C60 91 68.5 99 68.5 112" />
        <path d="M84.5 205C84.5 160 105 141 125 130.5L170 105.5M98.5 378V198C98.5 163 117 150 135 140.5L170 122.5" />
        <path d="M129.5 356.5V146M129.5 220C129.5 192 149 171 170 158L203 140.5M98.5 205C100 180 117 169 130 162L158 149" />
        <path d="M98.5 205.5L129.5 220H170M98.5 225L129.5 239.5H170M13.5 344.5H98.5L129.5 327.5H142.5" />
      </g>
      <use href={`#${half}`} transform="matrix(-1 0 0 1 340 0)" />
    </svg>
  )
}

interface Props {
  /** For dark backgrounds: gold lines without the green tile. */
  light?: boolean
  size?: 'small' | 'normal' | 'full'
}

export function Logo({ light, size = 'normal' }: Props) {
  const small = size === 'small'
  const gate = <Gate className={small ? 'h-9' : size === 'full' ? 'h-[84px]' : 'h-[46px]'} />
  return (
    <span className={cn('inline-flex items-center font-serif leading-none font-medium', small ? 'gap-2 text-[17px]' : 'gap-2.5 text-2xl', size === 'full' && 'gap-5 text-[38px]', light ? 'text-gold' : 'text-brand')}>
      {light ? gate : <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-brand text-gold">{gate}</span>}
      {size === 'full' ? (
        <span>
          OmonBank
          <span className="mt-3 block font-sans text-[13px] tracking-[0.2em] uppercase">Private banking</span>
        </span>
      ) : 'OmonBank'}
    </span>
  )
}
