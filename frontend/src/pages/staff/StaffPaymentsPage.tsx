import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { apiFetch } from '@/lib/api'
import { formatDateTime, formatMoney } from '@/lib/format'
import type { Page, Payment } from '@/types/bank'

export function StaffPaymentsPage() {
  const [status, setStatus] = useState('')
  const [payType, setPayType] = useState('')

  const params = new URLSearchParams({ limit: '50' })
  if (status) params.set('status', status)
  if (payType) params.set('type', payType)

  const paymentsQ = useQuery({
    queryKey: ['staff-payments', status, payType],
    queryFn: () => apiFetch<Page<Payment>>(`/staff/payments?${params.toString()}`),
  })

  const payments = paymentsQ.data?.items ?? []

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Payments & Settlement</h1>
          <p>Review all inner and outer payment instructions across Omon Bank.</p>
        </div>
        <div className="row-actions">
          <select value={payType} onChange={(e) => setPayType(e.target.value)} style={{ padding: '8px 12px', borderRadius: 10, border: '1px solid var(--border)' }}>
            <option value="">All types</option>
            <option value="inner">Inner</option>
            <option value="outer">Outer</option>
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} style={{ padding: '8px 12px', borderRadius: 10, border: '1px solid var(--border)' }}>
            <option value="">All statuses</option>
            <option value="completed">Completed</option>
            <option value="held">Held</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      <section className="card">
        <div className="card-title">
          <span>Payment Instructions</span>
          <span className="text-muted" style={{ fontSize: '0.84rem' }}>{paymentsQ.data?.total ?? 0} total</span>
        </div>
        {payments.length === 0 ? (
          <div className="empty-state">No payment instructions match the filter.</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>ID</th><th>Date</th><th>Type</th><th>From</th><th>To</th><th>Bank</th><th>Purpose</th><th className="text-right">Amount</th><th>Status</th></tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.payment_id}>
                    <td className="mono">{p.payment_id}</td>
                    <td>{formatDateTime(p.created_at)}</td>
                    <td style={{ textTransform: 'capitalize' }}>{p.type}</td>
                    <td className="mono">{p.from_account_no}</td>
                    <td className="mono">{p.to_account_no}</td>
                    <td>{p.bank_name || 'Omon Bank'}</td>
                    <td>{p.purpose || '—'}</td>
                    <td className="text-right mono">{formatMoney(p.amount)}</td>
                    <td><StatusBadge status={p.status} /></td>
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
