import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { apiFetch } from '@/lib/api'
import { formatDateTime, formatMoney, parseApiError, toMinorUnits } from '@/lib/format'
import type { Page, StaffAccount, Transaction } from '@/types/bank'

export function StaffCoreBankingPage() {
  const qc = useQueryClient()
  const [statusFilter, setStatusFilter] = useState('')
  const [depositAcc, setDepositAcc] = useState('')
  const [depositAmt, setDepositAmt] = useState('500.00')
  const [depositDesc, setDepositDesc] = useState('Cash branch deposit')
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const accountsQ = useQuery({
    queryKey: ['staff-accounts', statusFilter],
    queryFn: () => apiFetch<Page<StaffAccount>>(`/staff/accounts?limit=50${statusFilter ? `&status=${statusFilter}` : ''}`),
  })
  const txListQ = useQuery({
    queryKey: ['staff-transactions'],
    queryFn: () => apiFetch<Page<Transaction>>('/staff/transactions?limit=30'),
  })
  const txDetailQ = useQuery({
    queryKey: ['staff-tx-detail', selectedTxId],
    queryFn: () => apiFetch<Transaction>(`/staff/transactions/${selectedTxId}`),
    enabled: Boolean(selectedTxId),
  })

  const statusMut = useMutation({
    mutationFn: ({ accountNo, status }: { accountNo: string; status: 'active' | 'frozen' | 'closed' }) =>
      apiFetch<StaffAccount>(`/staff/accounts/${accountNo}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      }),
    onSuccess: (a) => {
      setError('')
      setSuccess(`Account ${a.account_no} status changed to ${a.status}.`)
      void qc.invalidateQueries({ queryKey: ['staff-accounts'] })
    },
    onError: (err) => setError(parseApiError(err)),
  })

  const depositMut = useMutation({
    mutationFn: () =>
      apiFetch<Transaction>(`/staff/accounts/${selectedDepositAcc}/deposits`, {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({ amount: toMinorUnits(depositAmt), description: depositDesc.trim() }),
      }),
    onSuccess: (tx) => {
      setError('')
      setSuccess(`Deposited ${formatMoney(tx.amount, tx.currency_code)} (Transaction #${tx.transaction_id}).`)
      setSelectedTxId(tx.transaction_id)
      void qc.invalidateQueries({ queryKey: ['staff-accounts'] })
      void qc.invalidateQueries({ queryKey: ['staff-transactions'] })
    },
    onError: (err) => setError(parseApiError(err)),
  })

  const accounts = accountsQ.data?.items ?? []
  const selectedDepositAcc = depositAcc || accounts[0]?.account_no || ''
  const txs = txListQ.data?.items ?? []
  const txDetail = txDetailQ.data

  function handleDeposit(e: FormEvent) {
    e.preventDefault()
    if (!selectedDepositAcc) return
    depositMut.mutate()
  }

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Core Banking — Accounts & Double-Entry Ledger</h1>
          <p>Manage customer accounts, fund cash deposits, and inspect balanced debit/credit ledger entries.</p>
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ padding: '8px 12px', borderRadius: 10, border: '1px solid var(--border)' }}>
          <option value="">All accounts</option>
          <option value="active">Active</option>
          <option value="frozen">Frozen</option>
          <option value="closed">Closed</option>
        </select>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <section className="card">
        <div className="card-title">Cash Deposit to Customer Account</div>
        <form className="form-row" onSubmit={handleDeposit} style={{ alignItems: 'end' }}>
          <div className="field">
            <label htmlFor="depAcc">Account</label>
            <select id="depAcc" value={selectedDepositAcc} onChange={(e) => setDepositAcc(e.target.value)} required>
              {accounts.length === 0 && <option value="">No accounts yet</option>}
              {accounts.map((a) => (
                <option key={a.account_no} value={a.account_no}>
                  {a.account_no} (Cust #{a.customer_id} · {formatMoney(a.available_balance, a.currency_code)})
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="depAmt">Amount</label>
            <input id="depAmt" type="number" step="0.01" min="0.01" required value={depositAmt} onChange={(e) => setDepositAmt(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="depDesc">Description</label>
            <input id="depDesc" value={depositDesc} onChange={(e) => setDepositDesc(e.target.value)} />
          </div>
          <button type="submit" className="btn btn-success" disabled={!selectedDepositAcc || depositMut.isPending}>
            {depositMut.isPending ? 'Posting...' : 'Post Cash Deposit'}
          </button>
        </form>
      </section>

      <section className="card">
        <div className="card-title">All Customer Accounts ({accountsQ.data?.total ?? 0})</div>
        {accounts.length === 0 ? (
          <div className="empty-state">No accounts found.</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>Account No</th><th>Cust ID</th><th>Type</th><th className="text-right">Current</th><th className="text-right">Hold</th><th className="text-right">Available</th><th>Status</th><th></th></tr>
              </thead>
              <tbody>
                {accounts.map((a) => (
                  <tr key={a.account_no}>
                    <td className="mono">{a.account_no}</td>
                    <td className="mono">{a.customer_id}</td>
                    <td style={{ textTransform: 'capitalize' }}>{a.type}</td>
                    <td className="text-right mono">{formatMoney(a.current_balance, a.currency_code)}</td>
                    <td className="text-right mono text-muted">{formatMoney(a.hold_balance)}</td>
                    <td className="text-right mono" style={{ fontWeight: 700 }}>{formatMoney(a.available_balance, a.currency_code)}</td>
                    <td><StatusBadge status={a.status} /></td>
                    <td>
                      <div className="row-actions">
                        {a.status === 'active' && (
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => statusMut.mutate({ accountNo: a.account_no, status: 'frozen' })}>Freeze</button>
                        )}
                        {a.status === 'frozen' && (
                          <button type="button" className="btn btn-success btn-sm" onClick={() => statusMut.mutate({ accountNo: a.account_no, status: 'active' })}>Activate</button>
                        )}
                        {a.status !== 'closed' && (
                          <button type="button" className="btn btn-danger btn-sm" onClick={() => statusMut.mutate({ accountNo: a.account_no, status: 'closed' })}>Close</button>
                        )}
                      </div>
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
          <div className="card-title">All Transactions ({txListQ.data?.total ?? 0})</div>
          {txs.length === 0 ? (
            <div className="empty-state">No transactions recorded yet.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>ID</th><th>Date</th><th>Type</th><th className="text-right">Amount</th><th>Status</th></tr></thead>
                <tbody>
                  {txs.map((t) => (
                    <tr
                      key={t.transaction_id}
                      onClick={() => setSelectedTxId(t.transaction_id)}
                      style={{ cursor: 'pointer', background: t.transaction_id === selectedTxId ? 'var(--primary-soft)' : undefined }}
                    >
                      <td className="mono">{t.transaction_id}</td>
                      <td>{formatDateTime(t.created_at)}</td>
                      <td style={{ textTransform: 'capitalize' }}>{t.type.replaceAll('_', ' ')}</td>
                      <td className="text-right mono">{formatMoney(t.amount, t.currency_code)}</td>
                      <td><StatusBadge status={t.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-title">Double-Entry Ledger Postings {txDetail ? `— Tx #${txDetail.transaction_id}` : ''}</div>
          {!txDetail ? (
            <div className="empty-state">Click any transaction on the left to inspect its balanced debit & credit ledger entries.</div>
          ) : (
            <div className="stack" style={{ gap: 10 }}>
              <div className="text-muted" style={{ fontSize: '0.88rem' }}>{txDetail.description || 'Ledger transaction'}</div>
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>#</th><th>Account No</th><th>Side</th><th className="text-right">Amount</th></tr></thead>
                  <tbody>
                    {(txDetail.entries ?? []).map((e) => (
                      <tr key={e.entry_no}>
                        <td>{e.entry_no}</td>
                        <td className="mono">{e.account_no}</td>
                        <td><StatusBadge status={e.side} /></td>
                        <td className="text-right mono">{formatMoney(e.amount, txDetail.currency_code)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
