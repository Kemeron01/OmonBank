const COUNT = 58
const rings = Array.from({ length: COUNT + 1 }, (_, index) => {
  const part = index / COUNT
  return {
    cx: 213 + 118 * part,
    cy: 89 + 55 * part,
    rx: 72 + 69 * part,
    ry: 175 - 25 * part,
    turn: 32 - 37 * part,
    color: part < 0.5 ? '#95cdff' : '#c3b1ff',
    opacity: 0.17 + 0.35 * part,
  }
})

/** The engraved rings from the card. */
export function Rings({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 328 202" fill="none" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden>
      {rings.map(({ cx, cy, turn, color, opacity, ...size }) => (
        <ellipse key={cx} cx={cx} cy={cy} {...size} transform={`rotate(${turn} ${cx} ${cy})`} stroke={color} strokeOpacity={opacity} strokeWidth={0.72} />
      ))}
    </svg>
  )
}

export const brandGradient = 'bg-[linear-gradient(112deg,#0b1d53_0%,#1e42aa_49%,#426aee_82%,#897fef_100%)]'
