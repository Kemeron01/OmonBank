import { IconCalendarEvent, IconCheck, IconId, IconLock, IconMail, IconUser, IconUserPlus, IconX } from '@tabler/icons-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Card, Columns } from '@/components/ui/card'
import { Actions, Field, Pair, SelectField } from '@/components/ui/field'
import { Note } from '@/components/ui/note'
import { Failure, Loaded } from '@/components/ui/state'
import { access, departmentChoices, employeeName, useEmployees } from '@/features/staff/admin/employee'
import { api, ApiError } from '@/lib/api'
import { useAction } from '@/lib/data'
import { today } from '@/lib/format'
import type { Bank } from '@/types/bank'

const NOBODY = 'nobody'

/** Without an id in the address it adds an employee, with an id it changes one. */
export function EmployeeFormPage() {
  const { id } = useParams()
  const employees = useEmployees()
  return (
    <Page title={id ? 'Change employee' : 'New employee'} text={id ? `Employee No. ${id}` : 'Creates the employee and the login together.'} back="/staff/employees">
      <Loaded query={employees} lines={6}>
        {(page) => {
          const employee = page.items.find((item) => item.employee_id === id)
          if (id && !employee) return <Card><Failure error={new ApiError(404)} /></Card>
          return <EmployeeForm employee={employee} everybody={page.items} />
        }}
      </Loaded>
    </Page>
  )
}

function EmployeeForm({ employee, everybody }: { employee?: Bank['Employee']; everybody: Bank['Employee'][] }) {
  const navigate = useNavigate()
  const [form, setForm] = useState({
    first_name: employee?.first_name ?? '',
    last_name: employee?.last_name ?? '',
    email: employee?.email ?? '',
    role: employee?.role ?? '',
    hire_date: employee?.hire_date ?? today(),
    password: '',
  })
  const [department, setDepartment] = useState<Bank['Department']>(employee?.department ?? 'onboarding')
  const [supervisor, setSupervisor] = useState(employee?.supervisor_id ?? NOBODY)

  const save = useAction(
    () => {
      const { hire_date, password, ...rest } = form
      const common = { ...rest, department, supervisor_id: supervisor === NOBODY ? null : supervisor }
      return employee
        ? api(`/staff/employees/${employee.employee_id}`, { method: 'PATCH', body: common satisfies Bank['EmployeeUpdate'] })
        : api('/staff/employees', { method: 'POST', body: { ...common, hire_date, password } satisfies Bank['EmployeeCreate'] })
    },
    { success: employee ? 'The employee is changed.' : 'The employee can sign in now.', onDone: () => void navigate('/staff/employees') },
  )
  const bind = (name: keyof typeof form) => ({ value: form[name], onChange: (value: string) => setForm((old) => ({ ...old, [name]: value })), error: save.fields[name], required: true })

  return (
    <Columns
      side={
        <>
          <Card title="Access" icon={IconLock}>
            <ul className="divide-y">{[...access[department], 'Look at customers'].map((item) => <li key={item} className="flex gap-3 py-3 font-medium"><IconCheck className="size-[19px] shrink-0 text-green" aria-hidden />{item}</li>)}</ul>
          </Card>
          <Note title="The department gives the access">The role is only the name of the position, except Compliance Manager and Chief Financial Officer.</Note>
        </>
      }
    >
      <Card title="Employee" icon={IconUser}>
        <form className="flex flex-col gap-5" onSubmit={(event) => { event.preventDefault(); save.mutate() }}>
          <Pair>
            <Field label="First name" icon={IconUser} {...bind('first_name')} />
            <Field label="Last name" icon={IconUser} {...bind('last_name')} />
            <Field label="Role" icon={IconId} placeholder="Loan Officer" {...bind('role')} />
            <Field label="Hire date" type="date" icon={IconCalendarEvent} disabled={Boolean(employee)} {...bind('hire_date')} />
            <SelectField label="Department" value={department} onChange={(value) => setDepartment(value as Bank['Department'])} choices={departmentChoices} error={save.fields.department} />
            <SelectField label="Supervisor" value={supervisor} onChange={setSupervisor} error={save.fields.supervisor_id} choices={[{ value: NOBODY, title: 'Not set' }, ...everybody.filter((item) => item !== employee).map((item) => ({ value: item.employee_id, title: employeeName(item) }))]} />
          </Pair>
          <Field label="Email for sign-in" type="email" autoComplete="off" icon={IconMail} {...bind('email')} />
          {!employee && <Field label="First password" type="password" autoComplete="new-password" minLength={10} hint="At least 10 characters. Give it to the employee in person." icon={IconLock} {...bind('password')} />}
          <Actions>
            <Button variant="outline" onClick={() => void navigate('/staff/employees')}><IconX />Cancel</Button>
            <Button type="submit" disabled={save.isPending}>{employee ? <IconCheck /> : <IconUserPlus />}{employee ? 'Save' : 'Create employee'}</Button>
          </Actions>
        </form>
      </Card>
    </Columns>
  )
}
