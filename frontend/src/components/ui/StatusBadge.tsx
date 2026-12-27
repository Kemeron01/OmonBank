import { statusTone } from '@/lib/format'

export function StatusBadge({ status }: { status?: string | null }) {
  const val = status ?? 'unknown'
  const tone = statusTone(val)
  return <span className={`badge badge-${tone}`}>{val.replaceAll('_', ' ')}</span>
}
