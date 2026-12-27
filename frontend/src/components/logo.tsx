import { useId } from 'react'
import { cn } from '@/lib/cn'

/** The gate from the logo with every line. Smaller than 44px the lines run together. */
function Gate({ className, line = 5 }: { className?: string; line?: number }) {
  const half = useId()
  return (
    <svg viewBox="0 0 340 394" fill="none" stroke="currentColor" strokeWidth={line} className={className} aria-hidden>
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

/** The same gate for the bank card: only the frame, the arch and the door. public/favicon.svg repeats it. */
function SmallGate({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 26 30" fill="none" stroke="currentColor" strokeWidth={1.7} className={className} aria-hidden>
      <path d="M10 28.5H1.5V1.5H24.5V28.5H16V21.5C16 20 15 19.3 13 18C11 19.3 10 20 10 21.5Z" />
      <path d="M5.75 28.5V15.5C5.75 11 8.5 9.2 13 6.5C17.5 9.2 20.25 11 20.25 15.5V28.5" />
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
  const gate = small ? <SmallGate className="h-6" /> : size === 'full' ? <Gate className="h-[84px]" /> : <Gate className="h-[46px]" line={6} />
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
