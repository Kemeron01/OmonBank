import { ApiError } from '@/lib/api'

/** Format integer minor units (e.g. 1025 -> "10.25 USD"). */
export function formatMoney(minorUnits: number, currencyCode = ''): string {
  const value = (minorUnits / 100).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return currencyCode ? `${value} ${currencyCode}` : value
}

/** Convert decimal string (e.g. "25.50") to integer minor units (2550). */
export function toMinorUnits(input: string): number {
  const num = Number.parseFloat(input.replaceAll(',', '').trim())
  if (Number.isNaN(num) || num <= 0) return 0
  return Math.round(num * 100)
}

export function formatDate(iso?: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export function formatDateTime(iso?: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function parseApiError(err: unknown): string {
  if (err instanceof ApiError) {
    try {
      const data = JSON.parse(err.body) as { message?: string; code?: string; fields?: Record<string, string> }
      if (data.fields && Object.keys(data.fields).length > 0) {
        const first = Object.entries(data.fields)
          .map(([k, v]) => `${k}: ${v}`)
          .join(' · ')
        return `${data.message ?? 'Validation failed.'} (${first})`
      }
      return data.message ?? data.code ?? `Request failed (${err.status})`
    } catch {
      return err.body || `Request failed (${err.status})`
    }
  }
  return err instanceof Error ? err.message : 'Something went wrong.'
}

export function statusTone(status: string): 'green' | 'amber' | 'red' | 'blue' | 'gray' {
  const s = status.toLowerCase()
  if (['active', 'completed', 'approved', 'paid', 'matched', 'published', 'clear', 'low', 'released'].includes(s)) return 'green'
  if (['pending', 'held', 'under_review', 'in_progress', 'medium', 'grace_period', 'submitted', 'frozen'].includes(s)) return 'amber'
  if (['rejected', 'failed', 'blocked', 'closed', 'overdue', 'delinquent', 'high', 'cancelled', 'canceled'].includes(s)) return 'red'
  if (['new', 'virtual', 'physical', 'debit', 'credit'].includes(s)) return 'blue'
  return 'gray'
}
