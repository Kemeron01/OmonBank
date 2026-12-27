import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { apiFetch } from '@/lib/api'
import { useAuth } from '@/lib/useAuth'
import { formatDateTime, formatMoney } from '@/lib/format'
import type { Account, Card, ExchangeRate, Loan, Page, Payment } from '@/types/bank'

export function DashboardPage() {
  const { session } = useAuth()

  if (session?.kind === 'employee') {
    return (
      <div className="stack">
        <div className="page-header">
          <div>
            <h1>OmonBank Staff Overview</h1>
            <p>Signed in as {session.display_name} ({session.department ?? 'staff'})</p>
          </div>
          <Link to="/staff" className="btn btn-primary">Open Staff Console</Link>
        </div>
        <div className="grid grid-3">
          <div className="kpi">
            <div className="kpi-label">Onboarding & KYC</div>
            <div className="kpi-value">Review</div>
            <div className="kpi-sub">Verify, screen & activate customers</div>
          </div>
          <div className="kpi">
            <div className="kpi-label">Cards & Loans</div>
            <div className="kpi-value">Approve</div>
            <div className="kpi-sub">Process card and loan applications</div>
          </div>
          <div className="kpi">
            <div className="kpi-label">Monitoring</div>
            <div className="kpi-value">Alerts</div>
            <div className="kpi-sub">Inspect flagged transactions</div>
          </div>
        </div>
        <div className="card">
          <div className="card-title">Quick Navigation</div>
          <div className="row-actions">
            <Link to="/staff" className="btn btn-primary">Go to Staff Console</Link>
            <Link to="/rates" className="btn btn-secondary">View FX Rates</Link>
          </div>
        </div>
      </div>
    )
  }

  return <CustomerDashboard />
}

function CustomerDashboard() {
  const { session } = useAuth()
  const accountsQ = useQuery({ queryKey: ['me-accounts'], queryFn: () => apiFetch<Account[]>('/me/accounts') })
  const paymentsQ = useQuery({ queryKey: ['me-payments'], queryFn: () => apiFetch<Page<Payment>>('/me/payments?limit=5') })
  const cardsQ = useQuery({ queryKey: ['me-cards'], queryFn: () => apiFetch<Card[]>('/me/cards') })
  const loansQ = useQuery({ queryKey: ['me-loans'], queryFn: () => apiFetch<Loan[]>('/me/loans') })
  const ratesQ = useQuery({ queryKey: ['exchange-rates'], queryFn: () => apiFetch<ExchangeRate[]>('/exchange-rates') })

  const accounts = accountsQ.data ?? []
  const payments = paymentsQ.data?.items ?? []
  const cards = cardsQ.data ?? []
  const loans = loansQ.data ?? []
  const rates = ratesQ.data ?? []

  // Group available balances by currency
  const totalsByCurrency = accounts.reduce<Record<string, number>>((acc, a) => {
    acc[a.currency_code] = (acc[a.currency_code] ?? 0) + a.available_balance
    return acc
  }, {})

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>OmonBank</h1>
          <p>Welcome back, {session?.display_name}. Here is your banking snapshot.</p>
        </div>
        <div className="row-actions">
          <Link to="/payments" className="btn btn-primary">Send Money</Link>
          <Link to="/accounts" className="btn btn-secondary">Open Account</Link>
        </div>
      </div>

      {session?.customer_status === 'pending' && (
        <div className="alert alert-warn">
          Your customer profile is <strong>pending compliance approval</strong>. Go to{' '}
          <Link to="/profile"><strong>Profile & KYC</strong></Link> to upload an identity document and submit your registration application.
        </div>
      )}

      <div className="grid grid-4">
        <div className="kpi">
          <div className="kpi-label">Active Accounts</div>
          <div className="kpi-value">{accounts.length}</div>
          <div className="kpi-sub">
            {Object.entries(totalsByCurrency).length > 0
              ? Object.entries(totalsByCurrency).map(([c, v]) => formatMoney(v, c)).join(' · ')
              : 'No balances yet'}
          </div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Cards</div>
          <div className="kpi-value">{cards.length}</div>
          <div className="kpi-sub">{cards.filter((c) => c.status === 'active').length} active</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Active Loans</div>
          <div className="kpi-value">{loans.length}</div>
          <div className="kpi-sub">{loans.length > 0 ? `${formatMoney(loans[0].remaining_debt, loans[0].currency_code)} left` : 'No active loans'}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Account Status</div>
          <div style={{ marginTop: 10 }}><StatusBadge status={session?.customer_status ?? 'pending'} /></div>
          <div className="kpi-sub">Compliance verification</div>
        </div>
      </div>

      <div className="grid grid-2">
        <section className="card">
          <div className="card-title">
            <span>My Accounts</span>
            <Link to="/accounts" className="btn btn-secondary btn-sm">Manage</Link>
          </div>
          {accounts.length === 0 ? (
            <div className="empty-state">
              No bank accounts yet. Once approved, open a checking or savings account in USD, EUR, or UZS.
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr><th>Account</th><th>Type</th><th className="text-right">Available</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {accounts.slice(0, 4).map((a) => (
                    <tr key={a.account_no}>
                      <td className="mono">{a.account_no}</td>
                      <td style={{ textTransform: 'capitalize' }}>{a.type}</td>
                      <td className="text-right" style={{ fontWeight: 700 }}>{formatMoney(a.available_balance, a.currency_code)}</td>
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
            <span>Live FX Rates</span>
            <Link to="/rates" className="btn btn-secondary btn-sm">Converter</Link>
          </div>
          {rates.length === 0 ? (
            <div className="empty-state">No published exchange rates available.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr><th>Pair</th><th className="text-right">Buy</th><th className="text-right">Sell</th></tr>
                </thead>
                <tbody>
                  {rates.slice(0, 5).map((r) => (
                    <tr key={`${r.base_currency}-${r.quote_currency}`}>
                      <td><strong>{r.base_currency}/{r.quote_currency}</strong></td>
                      <td className="text-right mono">{r.buy_rate}</td>
                      <td className="text-right mono">{r.sell_rate}</td>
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
          <span>Recent Payments</span>
          <Link to="/payments" className="btn btn-secondary btn-sm">View all</Link>
        </div>
        {payments.length === 0 ? (
          <div className="empty-state">No payments sent yet.</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>Date</th><th>Type</th><th>To</th><th>Purpose</th><th className="text-right">Amount</th><th>Status</th></tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.payment_id}>
                    <td>{formatDateTime(p.created_at)}</td>
                    <td style={{ textTransform: 'capitalize' }}>{p.type}</td>
                    <td className="mono">{p.to_account_no}</td>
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
