import type { components } from './api'

export type Bank = components['schemas']

export interface Page<T> {
  items: T[]
  total: number
}
