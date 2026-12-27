import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { apiFetch } from '@/lib/api'
import { formatDate, formatMoney, parseApiError, toMinorUnits } from '@/lib/format'
import type { DelinquencyCase, Loan, LoanApplication, LoanDetails, LoanTariff, Page } from '@/types/bank'

export function StaffLoansPage() {
  const qc = useQueryClient()
  const [rate, setRate] = useState('14.50')
  const [maxAmt, setMaxAmt] = useState('10000.00')
  const [curr, setCurr] = useState('USD')
  const [term, setTerm] = useState('12')
  const [lateFee, setLateFee] = useState('25.00')
  const [selectedLoanId, setSelectedLoanId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const tariffsQ = useQuery({ queryKey: ['loan-tariffs'], queryFn: () => apiFetch<LoanTariff[]>('/loan-tariffs') })
  const appsQ = useQuery({ queryKey: ['staff-loan-apps'], queryFn: () => apiFetch<Page<LoanApplication>>('/staff/loan-applications?limit=50') })
  const loansQ = useQuery({ queryKey: ['staff-loans'], queryFn: () => apiFetch<Page<Loan>>('/staff/loans?limit=50') })
  const delinqQ = useQuery({ queryKey: ['staff-delinq'], queryFn: () => apiFetch<Page<DelinquencyCase>>('/staff/delinquency-cases?limit=50') })
  const loanDetailQ = useQuery({
    queryKey: ['staff-loan-detail', selectedLoanId],
    queryFn: () => apiFetch<LoanDetails>(`/staff/loans/${selectedLoanId}`),
    enabled: Boolean(selectedLoanId),
  })

  const addTariffMut = useMutation({
    mutationFn: () =>
      apiFetch<LoanTariff>('/staff/loan-tariffs', {
        method: 'POST',
        body: JSON.stringify({
          interest_rate: rate.trim(),
          max_amount: toMinorUnits(maxAmt),
          currency_code: curr,
          term: Number.parseInt(term, 10) || 12,
          late_fee: toMinorUnits(lateFee),
        }),
      }),
    onSuccess: (t) => {
      setError('')
      setSuccess(`Loan tariff #${t.tariff_id} created (${t.interest_rate}% / ${t.term} mo).`)
      void qc.invalidateQueries({ queryKey: ['loan-tariffs'] })
    },
    onError: (err) => setError(parseApiError(err)),
  })

  const decideMut = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'approved' | 'rejected' }) =>
      apiFetch(`/staff/loan-applications/${id}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      }),
    onSuccess: (_, v) => {
      setError('')
      setSuccess(`Loan application #${v.id} ${v.decision}.`)
      void qc.invalidateQueries({ queryKey: ['staff-loan-apps'] })
      void qc.invalidateQueries({ queryKey: ['staff-loans'] })
    },
    onError: (err) => setError(parseApiError(err)),
  })

  const moveStageMut = useMutation({
    mutationFn: ({ id, stage }: { id: string; stage: 'reminder' | 'call' | 'collections' }) =>
      apiFetch(`/staff/delinquency-cases/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ stage }),
      }),
    onSuccess: (_, v) => {
      setError('')
      setSuccess(`Delinquency case #${v.id} moved to ${v.stage}.`)
      void qc.invalidateQueries({ queryKey: ['staff-delinq'] })
    },
    onError: (err) => setError(parseApiError(err)),
  })

  function handleAddTariff(e: FormEvent) {
    e.preventDefault()
    addTariffMut.mutate()
  }

  const tariffs = tariffsQ.data ?? []
  const apps = appsQ.data?.items ?? []
  const loans = loansQ.data?.items ?? []
  const delinqs = delinqQ.data?.items ?? []
  const schedule = loanDetailQ.data?.schedule ?? loanDetailQ.data?.installments ?? []

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Loans & Delinquency</h1>
          <p>Manage loan tariffs, approve customer loan applications, inspect schedules, and handle collections.</p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="grid grid-2">
        <section className="card">
          <div className="card-title">Create New Loan Tariff</div>
          <form className="form-grid" onSubmit={handleAddTariff}>
            <div className="form-row">
              <div className="field">
                <label htmlFor="tRate">Interest Rate (%)</label>
                <input id="tRate" required value={rate} onChange={(e) => setRate(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="tCurr">Currency</label>
                <select id="tCurr" value={curr} onChange={(e) => setCurr(e.target.value)}>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="UZS">UZS</option>
                </select>
              </div>
            </div>
            <div className="form-row">
              <div className="field">
                <label htmlFor="tMax">Max Amount</label>
                <input id="tMax" type="number" step="0.01" required value={maxAmt} onChange={(e) => setMaxAmt(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="tTerm">Term (months)</label>
                <input id="tTerm" type="number" min="1" required value={term} onChange={(e) => setTerm(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="tFee">Late Fee</label>
                <input id="tFee" type="number" step="0.01" required value={lateFee} onChange={(e) => setLateFee(e.target.value)} />
              </div>
            </div>
            <button type="submit" className="btn btn-primary" disabled={addTariffMut.isPending}>Add Tariff</button>
          </form>
        </section>

        <section className="card">
          <div className="card-title">Configured Tariffs ({tariffs.length})</div>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>ID</th><th className="text-right">Rate</th><th className="text-right">Max</th><th>Term</th><th className="text-right">Late Fee</th></tr></thead>
              <tbody>
                {tariffs.map((t) => (
                  <tr key={t.tariff_id}>
                    <td className="mono">{t.tariff_id}</td>
                    <td className="text-right mono">{t.interest_rate}%</td>
                    <td className="text-right mono">{formatMoney(t.max_amount, t.currency_code)}</td>
                    <td>{t.term} mo</td>
                    <td className="text-right mono">{formatMoney(t.late_fee, t.currency_code)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="card">
        <div className="card-title">Loan Applications Queue ({appsQ.data?.total ?? 0})</div>
        {apps.length === 0 ? (
          <div className="empty-state">No loan applications yet.</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>App ID</th><th>Cust ID</th><th>Account</th><th className="text-right">Amount</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {apps.map((a) => (
                  <tr key={a.loan_application_id}>
                    <td className="mono">{a.loan_application_id}</td>
                    <td className="mono">{a.customer_id ?? '—'}</td>
                    <td className="mono">{a.account_no}</td>
                    <td className="text-right mono">{formatMoney(a.amount)}</td>
                    <td><StatusBadge status={a.status} /></td>
                    <td>
                      {a.status === 'pending' && (
                        <div className="row-actions">
                          <button type="button" className="btn btn-success btn-sm" onClick={() => decideMut.mutate({ id: a.loan_application_id, decision: 'approved' })}>Approve</button>
                          <button type="button" className="btn btn-danger btn-sm" onClick={() => decideMut.mutate({ id: a.loan_application_id, decision: 'rejected' })}>Reject</button>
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

      <div className="grid grid-2">
        <section className="card">
          <div className="card-title">Active & Closed Loans ({loansQ.data?.total ?? 0})</div>
          {loans.length === 0 ? (
            <div className="empty-state">No issued loans yet.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Loan</th><th>Account</th><th className="text-right">Principal</th><th className="text-right">Remaining</th><th>Status</th></tr></thead>
                <tbody>
                  {loans.map((l) => (
                    <tr
                      key={l.loan_id}
                      onClick={() => setSelectedLoanId(l.loan_id)}
                      style={{ cursor: 'pointer', background: l.loan_id === selectedLoanId ? 'var(--primary-soft)' : undefined }}
                    >
                      <td className="mono">{l.loan_id}</td>
                      <td className="mono">{l.account_no}</td>
                      <td className="text-right mono">{formatMoney(l.principal, l.currency_code)}</td>
                      <td className="text-right mono">{formatMoney(l.remaining_debt, l.currency_code)}</td>
                      <td><StatusBadge status={l.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {selectedLoanId && schedule.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <strong style={{ fontSize: '0.86rem' }}>Schedule for Loan #{selectedLoanId}</strong>
              <div className="table-wrap" style={{ marginTop: 6 }}>
                <table className="table">
                  <thead><tr><th>#</th><th>Due</th><th className="text-right">Due</th><th className="text-right">Paid</th><th>Status</th></tr></thead>
                  <tbody>
                    {schedule.map((i) => (
                      <tr key={i.installment_no}>
                        <td>{i.installment_no}</td>
                        <td>{formatDate(i.due_date)}</td>
                        <td className="text-right mono">{formatMoney(i.amount_due)}</td>
                        <td className="text-right mono">{formatMoney(i.amount_paid)}</td>
                        <td><StatusBadge status={i.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-title">Delinquency & Collections ({delinqQ.data?.total ?? 0})</div>
          {delinqs.length === 0 ? (
            <div className="empty-state">No delinquent loans at this time.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Case</th><th>Loan</th><th>Overdue</th><th>Stage</th><th></th></tr></thead>
                <tbody>
                  {delinqs.map((d) => (
                    <tr key={d.delinquency_id}>
                      <td className="mono">{d.delinquency_id}</td>
                      <td className="mono">{d.loan_id}</td>
                      <td>{d.days_overdue} days</td>
                      <td><StatusBadge status={d.stage} /></td>
                      <td>
                        <div className="row-actions">
                          {d.stage === 'reminder' && (
                            <button type="button" className="btn btn-secondary btn-sm" onClick={() => moveStageMut.mutate({ id: d.delinquency_id, stage: 'call' })}>Move to Call</button>
                          )}
                          {d.stage !== 'collections' && (
                            <button type="button" className="btn btn-danger btn-sm" onClick={() => moveStageMut.mutate({ id: d.delinquency_id, stage: 'collections' })}>Collections</button>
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
      </div>
    </div>
  )
}
