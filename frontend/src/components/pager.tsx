import { IconArrowLeft, IconArrowRight } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'

export const PAGE_SIZE = 20

// page buttons
export function Pager({ offset, total, onChange }: { offset: number; total: number; onChange: (offset: number) => void }) {
  if (total <= PAGE_SIZE) return null
  return (
    <div className="flex items-center justify-between gap-3 border-t pt-4 text-[14px] text-muted">
      <span>{offset + 1}–{Math.min(offset + PAGE_SIZE, total)} of {total}</span>
      <span className="flex gap-2">
        <Button variant="outline" size="sm" disabled={offset === 0} onClick={() => onChange(offset - PAGE_SIZE)}><IconArrowLeft />Newer</Button>
        <Button variant="outline" size="sm" disabled={offset + PAGE_SIZE >= total} onClick={() => onChange(offset + PAGE_SIZE)}>Older<IconArrowRight /></Button>
      </span>
    </div>
  )
}
