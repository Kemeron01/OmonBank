import type { components } from './api'

/** Every type of the API contract, for example Bank['Account']. */
export type Bank = components['schemas']

export interface Page<T> {
  items: T[]
  total: number
}
