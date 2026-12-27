import type { Key, ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface Column<T> {
  title: string
  cell: (row: T) => ReactNode
  /** Sums are aligned to the right. */
  right?: boolean
}

interface Props<T> {
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => Key
}

/** A table on a computer. On a phone every row becomes a block with names of the columns. */
export function Table<T>({ columns, rows, rowKey }: Props<T>) {
  return (
    <div className="-my-1 min-w-0 md:overflow-x-auto md:overscroll-x-none">
      <table className="block w-full border-collapse md:table">
        <thead className="hidden md:table-header-group">
          <tr className="border-b">
            {columns.map((column, index) => (
              <th key={index} scope="col" className={cn('h-9 pr-5 text-left text-[13px] font-medium whitespace-nowrap text-muted last:pr-0', column.right && 'text-right')}>
                {column.title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="block divide-y md:table-row-group">
          {rows.map((row) => (
            <tr key={rowKey(row)} className="block py-3 md:table-row md:py-0">
              {columns.map((column, index) => (
                <td
                  key={index}
                  data-title={column.title}
                  className={cn(
                    'flex min-h-9 items-center justify-between gap-4 text-right text-[14px] font-medium text-body before:shrink-0 before:text-[13px] before:font-medium before:text-muted before:content-[attr(data-title)] empty:hidden',
                    'md:table-cell md:h-[68px] md:pr-5 md:text-left md:before:content-none md:last:pr-0 md:empty:table-cell',
                    index === 0 && 'justify-start text-left before:content-none',
                    column.right && 'font-semibold whitespace-nowrap text-ink md:text-right',
                  )}
                >
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** The first cell of a row: icon and two lines. */
export function Lead({ icon, title, text }: { icon?: ReactNode; title: ReactNode; text?: ReactNode }) {
  return (
    <span className="flex min-w-0 items-center gap-3 py-1">
      {icon}
      <span className="min-w-0">
        <span className="block text-[15px] font-semibold text-ink">{title}</span>
        {text && <span className="block text-[13px] leading-[18px] text-muted">{text}</span>}
      </span>
    </span>
  )
}
