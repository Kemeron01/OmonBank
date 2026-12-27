import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { apiFetch } from '@/lib/api'
import { formatDate, parseApiError } from '@/lib/format'
import type { Department, Employee, Page } from '@/types/bank'

const DEPT_CODES = [
  'core_banking',
  'onboarding',
  'monitoring',
  'cards',
  'loans',
  'payments',
  'compliance',
  'treasury',
  'admin',
]

export function StaffAdminPage() {
  const qc = useQueryClient()
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('Officer')
  const [department, setDepartment] = useState('compliance')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const deptsQ = useQuery({ queryKey: ['staff-depts'], queryFn: () => apiFetch<Department[]>('/staff/departments') })
  const empsQ = useQuery({ queryKey: ['staff-emps'], queryFn: () => apiFetch<Page<Employee>>('/staff/employees?limit=100') })

  const createMut = useMutation({
    mutationFn: () =>
      apiFetch<Employee>('/staff/employees', {
        method: 'POST',
        body: JSON.stringify({
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          email: email.trim(),
          password,
          role: role.trim(),
          department,
        }),
      }),
    onSuccess: (e) => {
      setError('')
      setSuccess(`Employee ${e.first_name} ${e.last_name} (${e.department}) created!`)
      setFirstName('')
      setLastName('')
      setEmail('')
      setPassword('')
      void qc.invalidateQueries({ queryKey: ['staff-emps'] })
    },
    onError: (err) => setError(parseApiError(err)),
  })

  function handleCreate(e: FormEvent) {
    e.preventDefault()
    createMut.mutate()
  }

  const depts = deptsQ.data ?? []
  const emps = empsQ.data?.items ?? []

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Administration — Departments & Employees</h1>
          <p>View all 8 Omon Bank departments and manage staff accounts across roles.</p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="grid grid-2">
        <section className="card">
          <div className="card-title">Add New Employee</div>
          <form className="form-grid" onSubmit={handleCreate}>
            <div className="form-row">
              <div className="field">
                <label htmlFor="eFirst">First Name</label>
                <input id="eFirst" required value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="Malika" />
              </div>
              <div className="field">
                <label htmlFor="eLast">Last Name</label>
                <input id="eLast" required value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="Saidova" />
              </div>
            </div>
            <div className="form-row">
              <div className="field">
                <label htmlFor="eEmail">Email</label>
                <input id="eEmail" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="malika@omonbank.example" />
              </div>
              <div className="field">
                <label htmlFor="ePass">Password (min 10 chars)</label>
                <input id="ePass" type="password" minLength={10} required value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
            </div>
            <div className="form-row">
              <div className="field">
                <label htmlFor="eDept">Department</label>
                <select id="eDept" value={department} onChange={(e) => setDepartment(e.target.value)}>
                  {DEPT_CODES.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="eRole">Role Title</label>
                <input id="eRole" required value={role} onChange={(e) => setRole(e.target.value)} placeholder="Compliance Manager" />
              </div>
            </div>
            <button type="submit" className="btn btn-primary" disabled={createMut.isPending}>Create Employee</button>
          </form>
        </section>

        <section className="card">
          <div className="card-title">Bank Departments ({depts.length})</div>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>ID</th><th>Department</th><th>Locations</th></tr></thead>
              <tbody>
                {depts.map((d) => (
                  <tr key={d.department_id}>
                    <td className="mono">{d.department_id}</td>
                    <td><strong>{d.name}</strong></td>
                    <td className="text-muted">{d.locations.join(', ') || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="card">
        <div className="card-title">Employees ({empsQ.data?.total ?? 0})</div>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>ID</th><th>Name</th><th>Email</th><th>Department</th><th>Role</th><th>Hire Date</th></tr></thead>
            <tbody>
              {emps.map((e) => (
                <tr key={e.employee_id}>
                  <td className="mono">{e.employee_id}</td>
                  <td><strong>{e.first_name} {e.last_name}</strong></td>
                  <td>{e.email}</td>
                  <td><StatusBadge status={e.department} /></td>
                  <td>{e.role}</td>
                  <td>{formatDate(e.hire_date)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
