export type Tone = 'blue' | 'green' | 'amber' | 'red' | 'violet' | 'gray'

export const tones: Record<Tone, string> = {
  blue: 'bg-blue-soft text-blue',
  green: 'bg-green-soft text-green',
  amber: 'bg-amber-soft text-amber',
  red: 'bg-red-soft text-red',
  violet: 'bg-violet-soft text-violet',
  gray: 'bg-canvas text-muted',
}
