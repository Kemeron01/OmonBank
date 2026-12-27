import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { apiFetch } from '@/lib/api'
import { formatDateTime, formatMoney, parseApiError } from '@/lib/format'
import type { Account, Currency, Page, Transaction } from '@/types/bank'

export function AccountsPage() {
  const qc = useQueryClient()
  const [currency, setCurrency] = useState('USD')
  const [type, setType] = useState<'checking' | 'savings'>('checking')
  const [selectedNo, setSelectedNo] = useState<string | null>(null)
  const [txTypeFilter, setTxTypeFilter] = useState('')
  const [txFrom, setTxFrom] = useState('')
  const [txTo, setTxTo] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const accountsQ = useQuery({ queryKey: ['me-accounts'], queryFn: () => apiFetch<Account[]>('/me/accounts') })
  const currenciesQ = useQuery({ queryKey: ['currencies'], queryFn: () => apiFetch<Currency[]>('/currencies') })

  const activeAccountNo = selectedNo ?? accountsQ.data?.[0]?.account_no ?? null
  const txParams = new URLSearchParams({ limit: '30' })
  if (txTypeFilter) txParams.set('type', txTypeFilter)
  if (txFrom) txParams.set('from', txFrom)
  if (txTo) txParams.set('to', txTo)

  const txQ = useQuery({
    queryKey: ['account-tx', activeAccountNo, txTypeFilter, txFrom, txTo],
    queryFn: () => apiFetch<Page<Transaction>>(`/me/accounts/${activeAccountNo}/transactions?${txParams.toString()}`),
    enabled: Boolean(activeAccountNo),
  })

  const openMut = useMutation({
    mutationFn: () =>
      apiFetch<Account>('/me/accounts', {
        method: 'POST',
        body: JSON.stringify({ currency_code: currency, type }),
      }),
    onSuccess: (acc) => {
      setError('')
      setSuccess(`Opened ${acc.type} account ${acc.account_no} (${acc.currency_code}).`)
      setSelectedNo(acc.account_no)
      void qc.invalidateQueries({ queryKey: ['me-accounts'] })
    },
    onError: (err) => {
      setSuccess('')
      setError(parseApiError(err))
    },
  })

  function handleOpen(e: FormEvent) {
    e.preventDefault()
    openMut.mutate()
  }

  const accounts = accountsQ.data ?? []
  const currencies = currenciesQ.data ?? [{ currency_code: 'USD', name: 'US Dollar' }]
  const txs = txQ.data?.items ?? []

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Accounts & Ledger</h1>
          <p>Create multi-currency accounts and inspect current, hold, and available balances.</p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="grid grid-2">
        <section className="card">
          <div className="card-title">Open a New Account</div>
          <form className="form-grid" onSubmit={handleOpen}>
            <div className="form-row">
              <div className="field">
                <label htmlFor="accCurr">Currency</label>
                <select id="accCurr" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                  {currencies.map((c) => (
                    <option key={c.currency_code} value={c.currency_code}>
                      {c.currency_code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="accType">Account Type</label>
                <select id="accType" value={type} onChange={(e) => setType(e.target.value as 'checking' | 'savings')}>
                  <option value="checking">Checking</option>
                  <option value="savings">Savings</option>
                </select>
              </div>
            </div>
            <button type="submit" className="btn btn-primary" disabled={openMut.isPending}>
              {openMut.isPending ? 'Opening...' : 'Open Account'}
            </button>
          </form>
        </section>

        <section className="card">
          <div className="card-title">My Accounts ({accounts.length})</div>
          {accounts.length === 0 ? (
            <div className="empty-state">No accounts yet. Customer status must be active to open an account.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr><th>Account No</th><th>Type</th><th className="text-right">Current</th><th className="text-right">Hold</th><th className="text-right">Available</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {accounts.map((a) => (
                    <tr
                      key={a.account_no}
                      onClick={() => setSelectedNo(a.account_no)}
                      style={{ cursor: 'pointer', background: a.account_no === activeAccountNo ? 'var(--primary-soft)' : undefined }}
                    >
                      <td className="mono">{a.account_no}</td>
                      <td style={{ textTransform: 'capitalize' }}>{a.type}</td>
                      <td className="text-right mono">{formatMoney(a.current_balance, a.currency_code)}</td>
                      <td className="text-right mono text-muted">{formatMoney(a.hold_balance)}</td>
                      <td className="text-right mono" style={{ fontWeight: 700 }}>{formatMoney(a.available_balance, a.currency_code)}</td>
                      <td><StatusBadge status={a.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <section className="card">
        <div className="card-title">
          <span>Transaction History {activeAccountNo ? `— ${activeAccountNo}` : ''}</span>
          <span className="text-muted" style={{ fontSize: '0.84rem' }}>{txQ.data?.total ?? 0} total</span>
        </div>
        <div className="form-row" style={{ marginBottom: 14 }}>
          <div className="field">
            <label htmlFor="txType">Type</label>
            <select id="txType" value={txTypeFilter} onChange={(e) => setTxTypeFilter(e.target.value)}>
              <option value="">All types</option>
              <option value="deposit">Deposit</option>
              <option value="inner">Inner transfer</option>
              <option value="outer">Outer transfer</option>
              <option value="card_payment">Card payment</option>
              <option value="loan_disbursement">Loan disbursement</option>
              <option value="loan_repayment">Loan repayment</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="txFrom">From Date</label>
            <input id="txFrom" type="date" value={txFrom} onChange={(e) => setTxFrom(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="txTo">To Date</label>
            <input id="txTo" type="date" value={txTo} onChange={(e) => setTxTo(e.target.value)} />
          </div>
        </div>
        {!activeAccountNo ? (
          <div className="empty-state">Select an account to view its ledger transactions.</div>
        ) : txs.length === 0 ? (
          <div className="empty-state">No transactions recorded on this account yet.</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>Date</th><th>Type</th><th>Description</th><th className="text-right">Amount</th><th>Status</th></tr>
              </thead>
              <tbody>
                {txs.map((t) => (
                  <tr key={t.transaction_id}>
                    <td>{formatDateTime(t.created_at)}</td>
                    <td style={{ textTransform: 'capitalize' }}>{t.type.replaceAll('_', ' ')}</td>
                    <td>{t.description || '—'}</td>
                    <td className={`text-right mono ${t.direction === 'in' ? 'text-green' : 'text-red'}`}>
                      {t.direction === 'in' ? '+' : '-'}{formatMoney(t.amount, t.currency_code)}
                    </td>
                    <td><StatusBadge status={t.status} /></td>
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
