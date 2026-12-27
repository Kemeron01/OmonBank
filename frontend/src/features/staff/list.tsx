import type { Icon } from '@tabler/icons-react'
import { useState, type Key } from 'react'
import { PAGE_SIZE, Pager } from '@/components/pager'
import { Card } from '@/components/ui/card'
import { Empty, Loaded } from '@/components/ui/state'
import { Table, type Column } from '@/components/ui/table'
import { query } from '@/lib/api'
import { useApi } from '@/lib/data'
import type { Page } from '@/types/bank'

interface Props<T> {
  path: string
  filters?: Record<string, string | boolean | undefined>
  title?: string
  icon: Icon
  empty: string
  columns: Column<T>[]
  rowKey: (row: T) => Key
}

/** A long list of the staff API with pages. */
export function PagedList<T>({ path, filters = {}, ...props }: Props<T>) {
  // A new filter starts from the first page.
  const text = query(filters)
  return <List key={path + text} path={path} filters={filters} {...props} />
}

function List<T>({ path, filters, title, icon, empty, columns, rowKey }: Props<T>) {
  const [offset, setOffset] = useState(0)
  const list = useApi<Page<T>>(path + query({ ...filters, limit: PAGE_SIZE, offset: offset || undefined }))
  return (
    <Card title={title} icon={title ? icon : undefined}>
      <Loaded query={list} lines={5}>
        {(page) =>
          page.items.length === 0 ? <Empty icon={icon} title="Nothing here" text={empty} /> : (
            <>
              <Table rows={page.items} rowKey={rowKey} columns={columns} />
              <Pager offset={offset} total={page.total} onChange={setOffset} />
            </>
          )
        }
      </Loaded>
    </Card>
  )
}
