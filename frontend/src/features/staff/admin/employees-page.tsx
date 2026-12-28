import { IconUserPlus, IconUsersGroup } from '@tabler/icons-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Filter } from '@/components/ui/filter'
import { Lead } from '@/components/ui/table'
import { Avatar } from '@/components/ui/tile'
import { departmentChoices, employeeName, useEmployees } from '@/features/staff/admin/employee'
import { PagedList } from '@/features/staff/list'
import { OpenLink } from '@/features/staff/open-link'
import { formatDate, label } from '@/lib/format'
import type { Bank } from '@/types/bank'

// employees page
export function EmployeesPage() {
  const [department, setDepartment] = useState<'' | Bank['Department']>('')
  const everybody = useEmployees()
  const nameOf = (id: string | null) => {
    const employee = everybody.data?.items.find((item) => item.employee_id === id)
    return employee ? employeeName(employee) : id ? `No. ${id}` : 'Not set'
  }
  return (
    <Page title="Employees" text="People who work in the bank." actions={<Button asChild><Link to="/staff/employees/new"><IconUserPlus />Add employee</Link></Button>}>
      <Filter value={department} onChange={setDepartment} options={[{ value: '', title: 'All departments' }, ...departmentChoices]} />
      <PagedList<Bank['Employee']>
        path="/staff/employees"
        filters={{ department }}
        icon={IconUsersGroup}
        empty="Nobody works in this department yet."
        rowKey={(row) => row.employee_id}
        columns={[
          { title: 'Employee', cell: (row) => <Lead icon={<Avatar name={employeeName(row)} />} title={employeeName(row)} text={row.role} /> },
          { title: 'Department', cell: (row) => label(row.department) },
          { title: 'Supervisor', cell: (row) => nameOf(row.supervisor_id) },
          { title: 'Email', cell: (row) => <span className="break-all">{row.email}</span> },
          { title: 'Hired', cell: (row) => formatDate(row.hire_date) },
          { title: '', right: true, cell: (row) => <OpenLink to={`/staff/employees/${row.employee_id}`} title="Change" /> },
        ]}
      />
    </Page>
  )
}
