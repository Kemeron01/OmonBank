import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { apiFetch } from '@/lib/api'
import { formatDateTime, formatMoney, parseApiError, toMinorUnits } from '@/lib/format'
import type { Account, Page, Payment, PaymentQuote } from '@/types/bank'

export function PaymentsPage() {
  const qc = useQueryClient()
  const [fromNo, setFromNo] = useState('')
  const [payType, setPayType] = useState<'inner' | 'outer'>('inner')
  const [toNo, setToNo] = useState('')
  const [bankName, setBankName] = useState('')
  const [amountStr, setAmountStr] = useState('10.00')
  const [purpose, setPurpose] = useState('')
  const [quote, setQuote] = useState<PaymentQuote | null>(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const accountsQ = useQuery({ queryKey: ['me-accounts'], queryFn: () => apiFetch<Account[]>('/me/accounts') })
  const paymentsQ = useQuery({ queryKey: ['me-payments'], queryFn: () => apiFetch<Page<Payment>>('/me/payments?limit=30') })

  const selectedFrom = fromNo || accountsQ.data?.[0]?.account_no || ''

  const quoteMut = useMutation({
    mutationFn: () =>
      apiFetch<PaymentQuote>('/me/payments/quote', {
        method: 'POST',
        body: JSON.stringify({
          from_account_no: selectedFrom,
          to_account_no: toNo.trim(),
          amount: toMinorUnits(amountStr),
        }),
      }),
    onSuccess: (q) => {
      setError('')
      setQuote(q)
    },
    onError: (err) => {
      setQuote(null)
      setError(parseApiError(err))
    },
  })

  const sendMut = useMutation({
    mutationFn: () =>
      apiFetch<Payment>('/me/payments', {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({
          from_account_no: selectedFrom,
          type: payType,
          to_account_no: toNo.trim(),
          bank_name: payType === 'outer' ? bankName.trim() : undefined,
          amount: toMinorUnits(amountStr),
          purpose: purpose.trim(),
        }),
      }),
    onSuccess: (p) => {
      setError('')
      setQuote(null)
      setSuccess(`Payment #${p.payment_id} created with status: ${p.status}.`)
      setPurpose('')
      void qc.invalidateQueries({ queryKey: ['me-payments'] })
      void qc.invalidateQueries({ queryKey: ['me-accounts'] })
    },
    onError: (err) => {
      setSuccess('')
      setError(parseApiError(err))
    },
  })

  const cancelMut = useMutation({
    mutationFn: (paymentId: string) =>
      apiFetch<Payment>(`/me/payments/${paymentId}/cancel`, { method: 'POST' }),
    onSuccess: (p) => {
      setSuccess(`Payment #${p.payment_id} cancelled.`)
      setError('')
      void qc.invalidateQueries({ queryKey: ['me-payments'] })
      void qc.invalidateQueries({ queryKey: ['me-accounts'] })
    },
    onError: (err) => setError(parseApiError(err)),
  })

  function handleSend(e: FormEvent) {
    e.preventDefault()
    if (toMinorUnits(amountStr) <= 0) {
      setError('Enter an amount greater than 0.')
      return
    }
    sendMut.mutate()
  }

  const accounts = accountsQ.data ?? []
  const payments = paymentsQ.data?.items ?? []

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Payments & Transfers</h1>
          <p>Send inner or outer transfers with live currency quotes and idempotent protection.</p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <section className="card">
        <div className="card-title">Send Money</div>
        <form className="form-grid" onSubmit={handleSend}>
          <div className="form-row">
            <div className="field">
              <label htmlFor="fromAcc">From Account</label>
              <select id="fromAcc" value={selectedFrom} onChange={(e) => setFromNo(e.target.value)} required>
                {accounts.length === 0 && <option value="">No accounts available</option>}
                {accounts.map((a) => (
                  <option key={a.account_no} value={a.account_no}>
                    {a.account_no} ({formatMoney(a.available_balance, a.currency_code)})
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="payType">Transfer Type</label>
              <select id="payType" value={payType} onChange={(e) => { setPayType(e.target.value as 'inner' | 'outer'); setQuote(null) }}>
                <option value="inner">Inner (Omon Bank)</option>
                <option value="outer">Outer (External Bank)</option>
              </select>
            </div>
          </div>

          <div className="form-row">
            <div className="field">
              <label htmlFor="toAcc">Recipient Account No.</label>
              <input id="toAcc" required value={toNo} onChange={(e) => setToNo(e.target.value)} placeholder="20208000100010250001" />
            </div>
            {payType === 'outer' && (
              <div className="field">
                <label htmlFor="bankName">Recipient Bank Name</label>
                <input id="bankName" required value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="Example Bank" />
              </div>
            )}
            <div className="field">
              <label htmlFor="payAmount">Amount</label>
              <input id="payAmount" type="number" step="0.01" min="0.01" required value={amountStr} onChange={(e) => setAmountStr(e.target.value)} />
            </div>
          </div>

          <div className="field">
            <label htmlFor="purpose">Purpose</label>
            <input id="purpose" value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="Invoice payment, rent, gift..." />
          </div>

          {quote && (
            <div className="alert alert-info">
              Quote: Sending <strong>{formatMoney(quote.amount, quote.currency_code)}</strong> → Recipient gets{' '}
              <strong>{formatMoney(quote.receiver_amount, quote.receiver_currency_code)}</strong>
              {quote.rate ? ` (Rate: ${quote.rate})` : ' (Same currency)'}
            </div>
          )}

          <div className="row-actions">
            {payType === 'inner' && (
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!selectedFrom || !toNo.trim() || quoteMut.isPending}
                onClick={() => quoteMut.mutate()}
              >
                {quoteMut.isPending ? 'Calculating...' : 'Preview Quote'}
              </button>
            )}
            <button type="submit" className="btn btn-primary" disabled={!selectedFrom || sendMut.isPending}>
              {sendMut.isPending ? 'Sending...' : 'Send Payment'}
            </button>
          </div>
        </form>
      </section>

      <section className="card">
        <div className="card-title">
          <span>Payment History</span>
          <span className="text-muted" style={{ fontSize: '0.84rem' }}>{paymentsQ.data?.total ?? 0} total</span>
        </div>
        {payments.length === 0 ? (
          <div className="empty-state">No payments yet.</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>Date</th><th>Type</th><th>From</th><th>To</th><th>Purpose</th><th className="text-right">Amount</th><th>Status</th><th></th></tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.payment_id}>
                    <td>{formatDateTime(p.created_at)}</td>
                    <td style={{ textTransform: 'capitalize' }}>{p.type}</td>
                    <td className="mono">{p.from_account_no}</td>
                    <td className="mono">{p.to_account_no}</td>
                    <td>{p.purpose || '—'}</td>
                    <td className="text-right mono">{formatMoney(p.amount)}</td>
                    <td><StatusBadge status={p.status} /></td>
                    <td>
                      {(p.status === 'pending' || p.status === 'held') && (
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={cancelMut.isPending}
                          onClick={() => cancelMut.mutate(p.payment_id)}
                        >
                          Cancel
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
    </div>
  )
}
