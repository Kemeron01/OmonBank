import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { apiFetch } from '@/lib/api'
import { formatDateTime, formatMoney, parseApiError } from '@/lib/format'
import type {
  CardRequest,
  FraudAlert,
  LoanApplication,
  Page,
  RegistrationApplication,
  Watchlist,
} from '@/types/bank'

export function StaffPage() {
  const qc = useQueryClient()
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const regAppsQ = useQuery({
    queryKey: ['staff-reg-apps'],
    queryFn: () => apiFetch<Page<RegistrationApplication>>('/staff/registration-applications?limit=50'),
  })
  const watchlistsQ = useQuery({
    queryKey: ['staff-watchlists'],
    queryFn: () => apiFetch<Watchlist[]>('/staff/watchlists'),
  })
  const cardReqsQ = useQuery({
    queryKey: ['staff-card-reqs'],
    queryFn: () => apiFetch<Page<CardRequest>>('/staff/card-requests?limit=50'),
  })
  const loanAppsQ = useQuery({
    queryKey: ['staff-loan-apps'],
    queryFn: () => apiFetch<Page<LoanApplication>>('/staff/loan-applications?limit=50'),
  })
  const alertsQ = useQuery({
    queryKey: ['staff-alerts'],
    queryFn: () => apiFetch<Page<FraudAlert>>('/staff/fraud-alerts?limit=25'),
  })

  // Full 4-step Onboarding + Compliance approval in one click
  const approveCustomerMut = useMutation({
    mutationFn: async (app: RegistrationApplication) => {
      await apiFetch(`/staff/registration-applications/${app.application_id}/verifications`, {
        method: 'POST',
        body: JSON.stringify({ result: 'passed', comment: 'Verified via Staff Console' }),
      })
      const lists = watchlistsQ.data ?? []
      for (const wl of lists) {
        await apiFetch(`/staff/customers/${app.customer_id}/screenings`, {
          method: 'POST',
          body: JSON.stringify({ watchlist_id: wl.watchlist_id, result: 'clear' }),
        })
      }
      await apiFetch(`/staff/customers/${app.customer_id}/risk-rating`, {
        method: 'PUT',
        body: JSON.stringify({ risk_rating: 'low' }),
      })
      await apiFetch(`/staff/registration-applications/${app.application_id}/compliance-check`, {
        method: 'POST',
        body: JSON.stringify({ decision: 'approved', comment: 'Cleared by compliance' }),
      })
      return app
    },
    onSuccess: (app) => {
      setError('')
      setSuccess(`Customer #${app.customer_id} (Application #${app.application_id}) verified, screened & approved!`)
      void qc.invalidateQueries({ queryKey: ['staff-reg-apps'] })
    },
    onError: (err) => setError(parseApiError(err)),
  })

  const cardDecisionMut = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'approved' | 'rejected' }) =>
      apiFetch(`/staff/card-requests/${id}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision, comment: `${decision} via Staff Console` }),
      }),
    onSuccess: () => {
      setError('')
      setSuccess('Card request decision saved.')
      void qc.invalidateQueries({ queryKey: ['staff-card-reqs'] })
    },
    onError: (err) => setError(parseApiError(err)),
  })

  const loanDecisionMut = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'approved' | 'rejected' }) =>
      apiFetch(`/staff/loan-applications/${id}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision, comment: `${decision} via Staff Console` }),
      }),
    onSuccess: () => {
      setError('')
      setSuccess('Loan application decision saved.')
      void qc.invalidateQueries({ queryKey: ['staff-loan-apps'] })
    },
    onError: (err) => setError(parseApiError(err)),
  })

  const regApps = regAppsQ.data?.items ?? []
  const cardReqs = cardReqsQ.data?.items ?? []
  const loanApps = loanAppsQ.data?.items ?? []
  const alerts = alertsQ.data?.items ?? []

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Staff Operations Console</h1>
          <p>Approve customer onboarding (KYC/KYB + watchlists), card requests, and loan applications.</p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <section className="card">
        <div className="card-title">Customer Onboarding & Compliance Queue ({regApps.length})</div>
        {regApps.length === 0 ? (
          <div className="empty-state">No registration applications in queue.</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>App ID</th><th>Customer ID</th><th>Channel</th><th>Submitted</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {regApps.map((a) => (
                  <tr key={a.application_id}>
                    <td className="mono">{a.application_id}</td>
                    <td className="mono">{a.customer_id}</td>
                    <td style={{ textTransform: 'capitalize' }}>{a.channel}</td>
                    <td>{formatDateTime(a.submitted_at)}</td>
                    <td><StatusBadge status={a.status} /></td>
                    <td>
                      {a.status !== 'approved' && a.status !== 'rejected' && (
                        <button
                          type="button"
                          className="btn btn-success btn-sm"
                          disabled={approveCustomerMut.isPending}
                          onClick={() => approveCustomerMut.mutate(a)}
                        >
                          Verify & Approve
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid grid-2">
        <section className="card">
          <div className="card-title">Card Requests Queue ({cardReqs.length})</div>
          {cardReqs.length === 0 ? (
            <div className="empty-state">No card requests yet.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>ID</th><th>Account</th><th>Type</th><th>Status</th><th></th></tr></thead>
                <tbody>
                  {cardReqs.map((r) => (
                    <tr key={r.request_id}>
                      <td className="mono">{r.request_id}</td>
                      <td className="mono">{r.account_no}</td>
                      <td style={{ textTransform: 'capitalize' }}>{r.card_type} {r.form}</td>
                      <td><StatusBadge status={r.status} /></td>
                      <td>
                        {r.status === 'pending' && (
                          <div className="row-actions">
                            <button type="button" className="btn btn-success btn-sm" onClick={() => cardDecisionMut.mutate({ id: r.request_id, decision: 'approved' })}>Approve</button>
                            <button type="button" className="btn btn-danger btn-sm" onClick={() => cardDecisionMut.mutate({ id: r.request_id, decision: 'rejected' })}>Reject</button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-title">Loan Applications Queue ({loanApps.length})</div>
          {loanApps.length === 0 ? (
            <div className="empty-state">No loan applications yet.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>ID</th><th>Account</th><th className="text-right">Amount</th><th>Status</th><th></th></tr></thead>
                <tbody>
                  {loanApps.map((l) => (
                    <tr key={l.loan_application_id}>
                      <td className="mono">{l.loan_application_id}</td>
                      <td className="mono">{l.account_no}</td>
                      <td className="text-right mono">{formatMoney(l.amount)}</td>
                      <td><StatusBadge status={l.status} /></td>
                      <td>
                        {l.status === 'pending' && (
                          <div className="row-actions">
                            <button type="button" className="btn btn-success btn-sm" onClick={() => loanDecisionMut.mutate({ id: l.loan_application_id, decision: 'approved' })}>Approve</button>
                            <button type="button" className="btn btn-danger btn-sm" onClick={() => loanDecisionMut.mutate({ id: l.loan_application_id, decision: 'rejected' })}>Reject</button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <section className="card">
        <div className="card-title">Fraud Alerts ({alerts.length})</div>
        {alerts.length === 0 ? (
          <div className="empty-state">No fraud alerts triggered.</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Alert ID</th><th>Transaction</th><th>Severity</th><th>Status</th><th>Created</th></tr></thead>
              <tbody>
                {alerts.map((al) => (
                  <tr key={al.alert_id}>
                    <td className="mono">{al.alert_id}</td>
                    <td className="mono">{al.transaction_id ?? '—'}</td>
                    <td><StatusBadge status={al.severity ?? 'medium'} /></td>
                    <td><StatusBadge status={al.status} /></td>
                    <td>{formatDateTime(al.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
