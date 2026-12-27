import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { apiFetch } from '@/lib/api'
import type { CustomerForStaff, Page } from '@/types/bank'

export function StaffCustomersPage() {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [risk, setRisk] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const params = new URLSearchParams({ limit: '50' })
  if (search.trim()) params.set('search', search.trim())
  if (status) params.set('status', status)
  if (risk) params.set('risk_rating', risk)

  const listQ = useQuery({
    queryKey: ['staff-customers', search, status, risk],
    queryFn: () => apiFetch<Page<CustomerForStaff>>(`/staff/customers?${params.toString()}`),
  })

  const detailQ = useQuery({
    queryKey: ['staff-customer', selectedId],
    queryFn: () => apiFetch<CustomerForStaff>(`/staff/customers/${selectedId}`),
    enabled: Boolean(selectedId),
  })

  const customers = listQ.data?.items ?? []
  const detail = detailQ.data

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Customers Directory</h1>
          <p>Search individual and corporate customers, inspect statuses and compliance risk ratings.</p>
        </div>
      </div>

      <section className="card">
        <div className="form-row">
          <div className="field">
            <label htmlFor="cSearch">Search (name, company, email)</label>
            <input id="cSearch" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Type to search..." />
          </div>
          <div className="field">
            <label htmlFor="cStatus">Status</label>
            <select id="cStatus" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All statuses</option>
              <option value="pending">Pending</option>
              <option value="active">Active</option>
              <option value="rejected">Rejected</option>
              <option value="blocked">Blocked</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="cRisk">Risk Rating</label>
            <select id="cRisk" value={risk} onChange={(e) => setRisk(e.target.value)}>
              <option value="">All risk ratings</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>
        </div>
      </section>

      <div className="grid grid-2">
        <section className="card">
          <div className="card-title">
            <span>Customers</span>
            <span className="text-muted" style={{ fontSize: '0.84rem' }}>{listQ.data?.total ?? 0} total</span>
          </div>
          {customers.length === 0 ? (
            <div className="empty-state">No customers match the current filters.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr><th>ID</th><th>Name / Company</th><th>Type</th><th>Status</th><th>Risk</th></tr>
                </thead>
                <tbody>
                  {customers.map((c) => (
                    <tr
                      key={c.customer_id}
                      onClick={() => setSelectedId(c.customer_id)}
                      style={{ cursor: 'pointer', background: c.customer_id === selectedId ? 'var(--primary-soft)' : undefined }}
                    >
                      <td className="mono">{c.customer_id}</td>
                      <td>
                        <strong>
                          {c.type === 'corporate' ? c.company_name : `${c.first_name ?? ''} ${c.last_name ?? ''}`.trim()}
                        </strong>
                        <div className="text-muted" style={{ fontSize: '0.8rem' }}>{c.email}</div>
                      </td>
                      <td style={{ textTransform: 'capitalize' }}>{c.type}</td>
                      <td><StatusBadge status={c.status} /></td>
                      <td>{c.risk_rating ? <StatusBadge status={c.risk_rating} /> : <span className="text-muted">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-title">Customer Profile Details</div>
          {!detail ? (
            <div className="empty-state">Click a customer on the left to inspect full profile details.</div>
          ) : (
            <div className="stack" style={{ gap: 10, fontSize: '0.92rem' }}>
              <div className="row-actions">
                <StatusBadge status={detail.status} />
                {detail.risk_rating && <StatusBadge status={detail.risk_rating} />}
              </div>
              <div><strong>Customer ID:</strong> <span className="mono">{detail.customer_id}</span></div>
              <div><strong>Type:</strong> <span style={{ textTransform: 'capitalize' }}>{detail.type}</span></div>
              {detail.type === 'individual' ? (
                <>
                  <div><strong>Name:</strong> {detail.first_name} {detail.last_name}</div>
                  <div><strong>Birth Date:</strong> {detail.birth_date ?? '—'}</div>
                </>
              ) : (
                <>
                  <div><strong>Company:</strong> {detail.company_name}</div>
                  <div><strong>Registration No:</strong> <span className="mono">{detail.registration_no}</span></div>
                </>
              )}
              <div><strong>Email:</strong> {detail.email}</div>
              <div><strong>Phones:</strong> {detail.phones.join(', ') || '—'}</div>
              <div><strong>Address:</strong> {detail.address.street}, {detail.address.city} {detail.address.zip}</div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
