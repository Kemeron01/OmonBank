import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { apiFetch } from '@/lib/api'
import { formatDate, formatMoney, parseApiError, toMinorUnits } from '@/lib/format'
import type { Account, Loan, LoanApplication, LoanDetails, LoanPaymentResult, LoanTariff } from '@/types/bank'

export function LoansPage() {
  const qc = useQueryClient()
  const [tariffId, setTariffId] = useState('')
  const [accountNo, setAccountNo] = useState('')
  const [amountStr, setAmountStr] = useState('1000.00')
  const [selectedLoanId, setSelectedLoanId] = useState<string | null>(null)
  const [repayAmount, setRepayAmount] = useState('100.00')
  const [repayFrom, setRepayFrom] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const tariffsQ = useQuery({ queryKey: ['loan-tariffs'], queryFn: () => apiFetch<LoanTariff[]>('/loan-tariffs') })
  const accountsQ = useQuery({ queryKey: ['me-accounts'], queryFn: () => apiFetch<Account[]>('/me/accounts') })
  const appsQ = useQuery({ queryKey: ['me-loan-apps'], queryFn: () => apiFetch<LoanApplication[]>('/me/loan-applications') })
  const loansQ = useQuery({ queryKey: ['me-loans'], queryFn: () => apiFetch<Loan[]>('/me/loans') })

  const activeLoanId = selectedLoanId ?? loansQ.data?.[0]?.loan_id ?? null
  const loanDetailQ = useQuery({
    queryKey: ['loan-detail', activeLoanId],
    queryFn: () => apiFetch<LoanDetails>(`/me/loans/${activeLoanId}`),
    enabled: Boolean(activeLoanId),
  })

  const selectedTariff = tariffId || tariffsQ.data?.[0]?.tariff_id || ''
  const selectedAccount = accountNo || accountsQ.data?.[0]?.account_no || ''
  const selectedRepayFrom = repayFrom || accountsQ.data?.[0]?.account_no || ''

  const applyMut = useMutation({
    mutationFn: () =>
      apiFetch<LoanApplication>('/me/loan-applications', {
        method: 'POST',
        body: JSON.stringify({
          tariff_id: selectedTariff,
          account_no: selectedAccount,
          amount: toMinorUnits(amountStr),
        }),
      }),
    onSuccess: (a) => {
      setError('')
      setSuccess(`Loan application #${a.loan_application_id} submitted for ${formatMoney(a.amount)}.`)
      void qc.invalidateQueries({ queryKey: ['me-loan-apps'] })
    },
    onError: (err) => {
      setSuccess('')
      setError(parseApiError(err))
    },
  })

  const repayMut = useMutation({
    mutationFn: () =>
      apiFetch<LoanPaymentResult>(`/me/loans/${activeLoanId}/payments`, {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({
          from_account_no: selectedRepayFrom,
          amount: toMinorUnits(repayAmount),
        }),
      }),
    onSuccess: (res) => {
      setError('')
      setSuccess(
        `Repayment recorded (Fee: ${formatMoney(res.late_fee_paid)}, Interest: ${formatMoney(res.interest_paid)}, Principal: ${formatMoney(res.principal_paid)}). Remaining: ${formatMoney(res.remaining_debt)}.`
      )
      void qc.invalidateQueries({ queryKey: ['me-loans'] })
      void qc.invalidateQueries({ queryKey: ['loan-detail', activeLoanId] })
      void qc.invalidateQueries({ queryKey: ['me-accounts'] })
    },
    onError: (err) => setError(parseApiError(err)),
  })

  function handleApply(e: FormEvent) {
    e.preventDefault()
    applyMut.mutate()
  }

  function handleRepay(e: FormEvent) {
    e.preventDefault()
    if (!activeLoanId) return
    repayMut.mutate()
  }

  const tariffs = tariffsQ.data ?? []
  const accounts = accountsQ.data ?? []
  const apps = appsQ.data ?? []
  const loans = loansQ.data ?? []
  const schedule = loanDetailQ.data?.schedule ?? loanDetailQ.data?.installments ?? []

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Loans</h1>
          <p>Browse loan tariffs, submit applications, track repayment deadlines, and repay installments.</p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="grid grid-2">
        <section className="card">
          <div className="card-title">Available Loan Tariffs</div>
          {tariffs.length === 0 ? (
            <div className="empty-state">No tariffs configured.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>ID</th><th className="text-right">Rate</th><th className="text-right">Max Amount</th><th>Term</th><th className="text-right">Late Fee</th></tr></thead>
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
          )}
        </section>

        <section className="card">
          <div className="card-title">Apply for a Loan</div>
          <form className="form-grid" onSubmit={handleApply}>
            <div className="field">
              <label htmlFor="loanTariff">Tariff</label>
              <select id="loanTariff" value={selectedTariff} onChange={(e) => setTariffId(e.target.value)} required>
                {tariffs.map((t) => (
                  <option key={t.tariff_id} value={t.tariff_id}>
                    #{t.tariff_id} — {t.interest_rate}% · max {formatMoney(t.max_amount, t.currency_code)} · {t.term} mo
                  </option>
                ))}
              </select>
            </div>
            <div className="form-row">
              <div className="field">
                <label htmlFor="loanAcc">Disbursement Account</label>
                <select id="loanAcc" value={selectedAccount} onChange={(e) => setAccountNo(e.target.value)} required>
                  {accounts.length === 0 && <option value="">No accounts available</option>}
                  {accounts.map((a) => (
                    <option key={a.account_no} value={a.account_no}>
                      {a.account_no} ({a.currency_code})
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="loanAmt">Amount</label>
                <input id="loanAmt" type="number" step="0.01" min="0.01" required value={amountStr} onChange={(e) => setAmountStr(e.target.value)} />
              </div>
            </div>
            <button type="submit" className="btn btn-primary" disabled={!selectedTariff || !selectedAccount || applyMut.isPending}>
              {applyMut.isPending ? 'Submitting...' : 'Submit Loan Application'}
            </button>
          </form>
        </section>
      </div>

      <section className="card">
        <div className="card-title">My Loan Applications</div>
        {apps.length === 0 ? (
          <div className="empty-state">No loan applications yet.</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>ID</th><th>Tariff</th><th>Account</th><th className="text-right">Amount</th><th>Status</th></tr></thead>
              <tbody>
                {apps.map((a) => (
                  <tr key={a.loan_application_id}>
                    <td className="mono">{a.loan_application_id}</td>
                    <td className="mono">{a.tariff_id}</td>
                    <td className="mono">{a.account_no}</td>
                    <td className="text-right mono">{formatMoney(a.amount)}</td>
                    <td><StatusBadge status={a.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card">
        <div className="card-title">Active Loans & Repayment Schedule</div>
        {loans.length === 0 ? (
          <div className="empty-state">No active loans yet.</div>
        ) : (
          <div className="stack">
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Loan ID</th><th>Account</th><th className="text-right">Principal</th><th className="text-right">Remaining Debt</th><th>Start Date</th><th>Status</th></tr></thead>
                <tbody>
                  {loans.map((l) => (
                    <tr
                      key={l.loan_id}
                      onClick={() => setSelectedLoanId(l.loan_id)}
                      style={{ cursor: 'pointer', background: l.loan_id === activeLoanId ? 'var(--primary-soft)' : undefined }}
                    >
                      <td className="mono">{l.loan_id}</td>
                      <td className="mono">{l.account_no}</td>
                      <td className="text-right mono">{formatMoney(l.principal, l.currency_code)}</td>
                      <td className="text-right mono" style={{ fontWeight: 700 }}>{formatMoney(l.remaining_debt, l.currency_code)}</td>
                      <td>{formatDate(l.start_date)}</td>
                      <td><StatusBadge status={l.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {activeLoanId && (
              <div className="grid grid-2">
                <form className="form-grid" onSubmit={handleRepay}>
                  <div className="card-title" style={{ marginBottom: 4 }}>Repay Loan #{activeLoanId}</div>
                  <div className="form-row">
                    <div className="field">
                      <label htmlFor="repayAcc">From Account</label>
                      <select id="repayAcc" value={selectedRepayFrom} onChange={(e) => setRepayFrom(e.target.value)} required>
                        {accounts.map((a) => (
                          <option key={a.account_no} value={a.account_no}>
                            {a.account_no} ({formatMoney(a.available_balance, a.currency_code)})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="repayAmt">Amount</label>
                      <input id="repayAmt" type="number" step="0.01" min="0.01" required value={repayAmount} onChange={(e) => setRepayAmount(e.target.value)} />
                    </div>
                  </div>
                  <button type="submit" className="btn btn-success" disabled={repayMut.isPending}>
                    {repayMut.isPending ? 'Processing...' : 'Make Repayment'}
                  </button>
                </form>

                <div>
                  <div className="card-title" style={{ marginBottom: 8 }}>Installments</div>
                  {schedule.length === 0 ? (
                    <div className="empty-state">No installment schedule returned.</div>
                  ) : (
                    <div className="table-wrap">
                      <table className="table">
                        <thead><tr><th>#</th><th>Due</th><th className="text-right">Due</th><th className="text-right">Paid</th><th>Status</th></tr></thead>
                        <tbody>
                          {schedule.map((inst) => (
                            <tr key={inst.installment_no}>
                              <td>{inst.installment_no}</td>
                              <td>{formatDate(inst.due_date)}</td>
                              <td className="text-right mono">{formatMoney(inst.amount_due)}</td>
                              <td className="text-right mono">{formatMoney(inst.amount_paid)}</td>
                              <td><StatusBadge status={inst.status} /></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
