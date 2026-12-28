import { IconBuildingSkyscraper } from '@tabler/icons-react'
import { Page } from '@/components/layout/page'
import { Card } from '@/components/ui/card'
import { Loaded } from '@/components/ui/state'
import { Lead, Table } from '@/components/ui/table'
import { Tile } from '@/components/ui/tile'
import { useApi } from '@/lib/data'
import type { Bank } from '@/types/bank'

// departments page
export function DepartmentsPage() {
  const departments = useApi<Bank['DepartmentInfo'][]>('/staff/departments')
  return (
    <Page title="Departments" text="They are created together with the bank.">
      <Card>
        <Loaded query={departments} lines={8}>
          {(list) => (
            <Table
              rows={list}
              rowKey={(row) => row.department_id}
              columns={[
                { title: 'Department', cell: (row) => <Lead icon={<Tile icon={IconBuildingSkyscraper} />} title={row.name} /> },
                { title: 'Locations', cell: (row) => row.locations.join(', ') },
              ]}
            />
          )}
        </Loaded>
      </Card>
    </Page>
  )
}
