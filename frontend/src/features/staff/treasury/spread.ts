import type { Bank } from '@/types/bank'

type State = 'planned' | 'now' | 'old'

/** The spread with the latest start that is not in the future works now. */
export function spreadStates(spreads: Bank['Spread'][], now: Date): Record<string, State> {
  const started = spreads.filter((spread) => new Date(spread.valid_from) <= now)
  const current = started.reduce<Bank['Spread'] | null>((best, spread) => (!best || new Date(spread.valid_from) > new Date(best.valid_from) ? spread : best), null)
  return Object.fromEntries(spreads.map((spread) => [spread.spread_id, spread === current ? 'now' : started.includes(spread) ? 'old' : 'planned']))
}
