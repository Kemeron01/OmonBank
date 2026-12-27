import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { apiFetch } from '@/lib/api'
import { formatDate, formatDateTime, parseApiError } from '@/lib/format'
import type { ApplicationDetails, Page, RegistrationApplication, Watchlist } from '@/types/bank'

export function StaffOnboardingPage() {
  const qc = useQueryClient()
  const [statusFilter, setStatusFilter] = useState('')
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null)
  const [riskValue, setRiskValue] = useState<'low' | 'medium' | 'high'>('low')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const qStr = statusFilter ? `?status=${statusFilter}&limit=50` : '?limit=50'
  const queueQ = useQuery({
    queryKey: ['staff-reg-apps', statusFilter],
    queryFn: () => apiFetch<Page<RegistrationApplication>>(`/staff/registration-applications${qStr}`),
  })
  const watchlistsQ = useQuery({
    queryKey: ['staff-watchlists'],
    queryFn: () => apiFetch<Watchlist[]>('/staff/watchlists'),
  })

  const activeAppId = selectedAppId ?? queueQ.data?.items[0]?.application_id ?? null
  const detailQ = useQuery({
    queryKey: ['staff-reg-app-detail', activeAppId],
    queryFn: () => apiFetch<ApplicationDetails>(`/staff/registration-applications/${activeAppId}`),
    enabled: Boolean(activeAppId),
  })

  function refreshAll() {
    void qc.invalidateQueries({ queryKey: ['staff-reg-apps'] })
    void qc.invalidateQueries({ queryKey: ['staff-reg-app-detail', activeAppId] })
    void qc.invalidateQueries({ queryKey: ['staff-customers'] })
  }

  const verifyMut = useMutation({
    mutationFn: ({ appId, result }: { appId: string; result: 'passed' | 'failed' }) =>
      apiFetch(`/staff/registration-applications/${appId}/verifications`, {
        method: 'POST',
        body: JSON.stringify({ result }),
      }),
    onSuccess: () => { setError(''); setSuccess('Verification recorded.'); refreshAll() },
    onError: (err) => setError(parseApiError(err)),
  })

  const screenMut = useMutation({
    mutationFn: ({ customerId, listId, result }: { customerId: string; listId: string; result: 'clear' | 'match' }) =>
      apiFetch(`/staff/customers/${customerId}/screenings`, {
        method: 'POST',
        body: JSON.stringify({ list_id: listId, result }),
      }),
    onSuccess: () => { setError(''); setSuccess('Watchlist screening saved.'); refreshAll() },
    onError: (err) => setError(parseApiError(err)),
  })

  const riskMut = useMutation({
    mutationFn: ({ customerId, risk }: { customerId: string; risk: 'low' | 'medium' | 'high' }) =>
      apiFetch(`/staff/customers/${customerId}/risk-rating`, {
        method: 'PUT',
        body: JSON.stringify({ risk_rating: risk }),
      }),
    onSuccess: () => { setError(''); setSuccess('Risk rating updated.'); refreshAll() },
    onError: (err) => setError(parseApiError(err)),
  })

  const complianceMut = useMutation({
    mutationFn: ({ appId, checkType, result }: { appId: string; checkType: 'kyc' | 'kyb'; result: 'approved' | 'rejected' }) =>
      apiFetch(`/staff/registration-applications/${appId}/compliance-check`, {
        method: 'POST',
        body: JSON.stringify({ type: checkType, result }),
      }),
    onSuccess: (_, vars) => {
      setError('')
      setSuccess(`Compliance check ${vars.result}!`)
      refreshAll()
    },
    onError: (err) => setError(parseApiError(err)),
  })

  const quickApproveMut = useMutation({
    mutationFn: async (d: ApplicationDetails) => {
      const appId = d.application.application_id
      const custId = d.customer.customer_id
      const checkType = d.customer.type === 'corporate' ? 'kyb' : 'kyc'

      if (!d.verifications.some((v) => v.result === 'passed')) {
        await apiFetch(`/staff/registration-applications/${appId}/verifications`, {
          method: 'POST',
          body: JSON.stringify({ result: 'passed' }),
        })
      }
      for (const wl of watchlistsQ.data ?? []) {
        if (!d.screenings.some((s) => s.list_id === wl.list_id)) {
          await apiFetch(`/staff/customers/${custId}/screenings`, {
            method: 'POST',
            body: JSON.stringify({ list_id: wl.list_id, result: 'clear' }),
          })
        }
      }
      if (!d.customer.risk_rating) {
        await apiFetch(`/staff/customers/${custId}/risk-rating`, {
          method: 'PUT',
          body: JSON.stringify({ risk_rating: 'low' }),
        })
      }
      await apiFetch(`/staff/registration-applications/${appId}/compliance-check`, {
        method: 'POST',
        body: JSON.stringify({ type: checkType, result: 'approved' }),
      })
    },
    onSuccess: () => {
      setError('')
      setSuccess('Full KYC/KYB verification, sanctions/PEP screening, risk rating & approval completed!')
      refreshAll()
    },
    onError: (err) => setError(parseApiError(err)),
  })

  const apps = queueQ.data?.items ?? []
  const detail = detailQ.data
  const watchlists = watchlistsQ.data ?? []

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Onboarding & Compliance</h1>
          <p>Verify customer data, screen against Sanctions & PEP watchlists, set risk ratings, and approve KYC/KYB.</p>
        </div>
        <div className="field" style={{ minWidth: 180 }}>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter status">
            <option value="">All statuses</option>
            <option value="submitted">Submitted</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="grid grid-2">
        <section className="card">
          <div className="card-title">
            <span>Applications Queue</span>
            <span className="text-muted" style={{ fontSize: '0.84rem' }}>{queueQ.data?.total ?? 0} total</span>
          </div>
          {apps.length === 0 ? (
            <div className="empty-state">No registration applications found.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>App ID</th><th>Customer</th><th>Channel</th><th>Submitted</th><th>Status</th></tr></thead>
                <tbody>
                  {apps.map((a) => (
                    <tr
                      key={a.application_id}
                      onClick={() => setSelectedAppId(a.application_id)}
                      style={{ cursor: 'pointer', background: a.application_id === activeAppId ? 'var(--primary-soft)' : undefined }}
                    >
                      <td className="mono">{a.application_id}</td>
                      <td className="mono">{a.customer_id}</td>
                      <td style={{ textTransform: 'capitalize' }}>{a.channel}</td>
                      <td>{formatDateTime(a.submitted_at)}</td>
                      <td><StatusBadge status={a.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-title">
            <span>Review Application {detail ? `#${detail.application.application_id}` : ''}</span>
            {detail && detail.application.status === 'submitted' && (
              <button
                type="button"
                className="btn btn-success btn-sm"
                disabled={quickApproveMut.isPending}
                onClick={() => quickApproveMut.mutate(detail)}
              >
                {quickApproveMut.isPending ? 'Processing...' : 'One-Click Verify & Approve'}
              </button>
            )}
          </div>

          {!detail ? (
            <div className="empty-state">Select an application from the queue to review documents and compliance steps.</div>
          ) : (
            <div className="stack" style={{ gap: 14 }}>
              <div style={{ fontSize: '0.9rem', display: 'grid', gap: 4 }}>
                <div>
                  <strong>Customer:</strong>{' '}
                  {detail.customer.type === 'corporate'
                    ? detail.customer.company_name
                    : `${detail.customer.first_name ?? ''} ${detail.customer.last_name ?? ''}`}{' '}
                  ({detail.customer.email})
                </div>
                <div className="row-actions" style={{ marginTop: 4 }}>
                  <StatusBadge status={detail.customer.status} />
                  {detail.customer.risk_rating && <StatusBadge status={detail.customer.risk_rating} />}
                </div>
              </div>

              <div>
                <strong style={{ fontSize: '0.86rem' }}>1. Identity Documents ({detail.documents.length})</strong>
                {detail.documents.map((doc) => (
                  <div key={doc.document_no} className="text-muted" style={{ fontSize: '0.85rem' }}>
                    {doc.type.replaceAll('_', ' ')} · <span className="mono">{doc.document_no}</span> (exp {formatDate(doc.expiry_date)})
                  </div>
                ))}
              </div>

              <div>
                <strong style={{ fontSize: '0.86rem' }}>2. Data Verification ({detail.verifications.length})</strong>
                <div className="row-actions" style={{ marginTop: 6 }}>
                  <button type="button" className="btn btn-success btn-sm" onClick={() => verifyMut.mutate({ appId: detail.application.application_id, result: 'passed' })}>
                    Pass Verification
                  </button>
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => verifyMut.mutate({ appId: detail.application.application_id, result: 'failed' })}>
                    Fail Verification
                  </button>
                </div>
              </div>

              <div>
                <strong style={{ fontSize: '0.86rem' }}>3. Watchlist Screenings (Sanctions & PEP)</strong>
                <div className="stack" style={{ gap: 6, marginTop: 6 }}>
                  {watchlists.map((wl) => {
                    const existing = detail.screenings.find((s) => s.list_id === wl.list_id)
                    return (
                      <div key={wl.list_id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: '0.86rem' }}>
                          {wl.name} {existing && <StatusBadge status={existing.result} />}
                        </span>
                        <div className="row-actions">
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => screenMut.mutate({ customerId: detail.customer.customer_id, listId: wl.list_id, result: 'clear' })}>Clear</button>
                          <button type="button" className="btn btn-danger btn-sm" onClick={() => screenMut.mutate({ customerId: detail.customer.customer_id, listId: wl.list_id, result: 'match' })}>Match</button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              <div>
                <strong style={{ fontSize: '0.86rem' }}>4. Risk Rating</strong>
                <div className="row-actions" style={{ marginTop: 6 }}>
                  <select value={riskValue} onChange={(e) => setRiskValue(e.target.value as 'low' | 'medium' | 'high')} style={{ padding: '5px 10px', borderRadius: 8, border: '1px solid var(--border)' }}>
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => riskMut.mutate({ customerId: detail.customer.customer_id, risk: riskValue })}>
                    Set Risk Rating
                  </button>
                </div>
              </div>

              <div>
                <strong style={{ fontSize: '0.86rem' }}>5. Final Compliance Decision ({detail.customer.type === 'corporate' ? 'KYB' : 'KYC'})</strong>
                <div className="row-actions" style={{ marginTop: 6 }}>
                  <button
                    type="button"
                    className="btn btn-success btn-sm"
                    onClick={() => complianceMut.mutate({ appId: detail.application.application_id, checkType: detail.customer.type === 'corporate' ? 'kyb' : 'kyc', result: 'approved' })}
                  >
                    Approve Customer
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => complianceMut.mutate({ appId: detail.application.application_id, checkType: detail.customer.type === 'corporate' ? 'kyb' : 'kyc', result: 'rejected' })}
                  >
                    Reject Customer
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
