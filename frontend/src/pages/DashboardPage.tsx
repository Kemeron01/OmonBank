import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { BankCard } from '@/components/ui/BankCard'
import { IconCard, IconLoan, IconTransfer, IconWallet } from '@/components/ui/Icons'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { apiFetch } from '@/lib/api'
import { formatDateTime, formatMoney } from '@/lib/format'
import { useAuth } from '@/lib/useAuth'
import type { Account, Card, ExchangeRate, Loan, Page, Payment } from '@/types/bank'

export function DashboardPage() {
  const { session } = useAuth()
  if (session?.kind === 'employee') return <StaffOverview />
  return <CustomerDashboard />
}

function StaffOverview() {
  const { session } = useAuth()
  const modules = [
    { to: '/staff/customers', title: 'Customers directory', desc: 'Search individual and corporate profiles, statuses, and risk ratings.' },
    { to: '/staff/onboarding', title: 'Onboarding and compliance', desc: 'Verify KYC and KYB documents, screen watchlists, and approve accounts.' },
    { to: '/staff/core-banking', title: 'Core banking and ledger', desc: 'Manage accounts, post cash deposits, and inspect double-entry postings.' },
    { to: '/staff/payments', title: 'Payments and settlement', desc: 'Review inner and outer payment instructions and statuses.' },
    { to: '/staff/monitoring', title: 'Fraud monitoring', desc: 'Adjust velocity rules, inspect alerts, and resolve investigation cases.' },
    { to: '/staff/cards', title: 'Cards operations', desc: 'Approve card requests, control card states, and simulate card purchases.' },
    { to: '/staff/loans', title: 'Loans and delinquency', desc: 'Configure tariffs, approve loans, inspect schedules, and manage collections.' },
    { to: '/staff/treasury', title: 'Treasury and FX rates', desc: 'Refresh market feeds, configure spreads, and approve manual rate overrides.' },
    { to: '/staff/admin', title: 'Departments and staff', desc: 'Manage all eight bank departments and employee accounts.' },
  ]

  return (
    <div className="stack">
      <section className="editorial-banner">
        <img src="/omonbank-architecture.jpg" alt="OmonBank Private Banking interior" />
        <div className="editorial-banner-content">
          <div>
            <h1>OmonBank Operations</h1>
            <p>Signed in as {session?.display_name}. Select a department below to review queues and ledger records.</p>
          </div>
          <Link to="/staff/onboarding" className="btn btn-primary">Review onboarding queue</Link>
        </div>
      </section>

      <div className="grid grid-3">
        {modules.map((m) => (
          <Link
            key={m.to}
            to={m.to}
            className="card"
            style={{ textDecoration: 'none', color: 'inherit', display: 'flex', flexDirection: 'column', gap: 6 }}
          >
            <div style={{ fontWeight: 700, fontSize: '0.98rem', color: 'var(--ink)' }}>{m.title}</div>
            <div className="text-muted" style={{ fontSize: '0.88rem' }}>{m.desc}</div>
          </Link>
        ))}
      </div>
    </div>
  )
}

function CustomerDashboard() {
  const { session } = useAuth()
  const accountsQ = useQuery({ queryKey: ['me-accounts'], queryFn: () => apiFetch<Account[]>('/me/accounts') })
  const paymentsQ = useQuery({ queryKey: ['me-payments'], queryFn: () => apiFetch<Page<Payment>>('/me/payments?limit=6') })
  const cardsQ = useQuery({ queryKey: ['me-cards'], queryFn: () => apiFetch<Card[]>('/me/cards') })
  const loansQ = useQuery({ queryKey: ['me-loans'], queryFn: () => apiFetch<Loan[]>('/me/loans') })
  const ratesQ = useQuery({ queryKey: ['exchange-rates'], queryFn: () => apiFetch<ExchangeRate[]>('/exchange-rates') })

  const accounts = accountsQ.data ?? []
  const payments = paymentsQ.data?.items ?? []
  const cards = cardsQ.data ?? []
  const loans = loansQ.data ?? []
  const rates = ratesQ.data ?? []

  const totalsByCurrency = accounts.reduce<Record<string, number>>((acc, a) => {
    acc[a.currency_code] = (acc[a.currency_code] ?? 0) + a.available_balance
    return acc
  }, {})
  const currencies = Object.keys(totalsByCurrency)
  const [selectedCurr, setSelectedCurr] = useState<string>('')
  const activeCurr = selectedCurr && totalsByCurrency[selectedCurr] !== undefined ? selectedCurr : currencies[0] ?? 'USD'
  const heroAmount = totalsByCurrency[activeCurr] ?? 0

  return (
    <div className="stack">
      <div className="page-header" style={{ marginBottom: 4 }}>
        <div>
          <h1>OmonBank</h1>
          <p>Good day, {session?.display_name}. Your accounts, cards, and recent transfers are up to date.</p>
        </div>
      </div>

      {session?.customer_status === 'pending' && (
        <div className="alert alert-warn">
          Your profile is waiting for compliance approval. Open{' '}
          <Link to="/profile"><strong>Profile</strong></Link> to upload an identity document and submit your registration application.
        </div>
      )}

      {/* Signature Ledger Balance Hero */}
      <section className="ledger-hero">
        <div>
          <div className="hero-balance-label">Available balance ({activeCurr})</div>
          <div className="hero-balance-figure">{formatMoney(heroAmount, activeCurr)}</div>
          <div className="hero-currency-tabs">
            {(currencies.length > 0 ? currencies : ['USD']).map((c) => (
              <button
                key={c}
                type="button"
                className={`currency-pill${c === activeCurr ? ' active' : ''}`}
                onClick={() => setSelectedCurr(c)}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <div className="hero-actions">
          <Link to="/payments" className="hero-action-btn primary">
            <IconTransfer />
            <span>Transfer funds</span>
          </Link>
          <Link to="/accounts" className="hero-action-btn">
            <IconWallet />
            <span>Open account</span>
          </Link>
          <Link to="/cards" className="hero-action-btn">
            <IconCard />
            <span>Manage cards</span>
          </Link>
          <Link to="/loans" className="hero-action-btn">
            <IconLoan />
            <span>Apply for loan</span>
          </Link>
        </div>
      </section>

      {/* Asymmetric Primary Workspace */}
      <div className="grid grid-asymmetric">
        <div className="stack">
          <section className="card">
            <div className="card-title">
              <span>Accounts ({accounts.length})</span>
              <Link to="/accounts" className="btn btn-secondary btn-sm">View all</Link>
            </div>
            {accounts.length === 0 ? (
              <div className="empty-state">
                No bank accounts yet. Once your profile is active, open a checking or savings account in USD, EUR, or UZS.
              </div>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr><th>Account number</th><th>Type</th><th className="text-right">Available</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {accounts.map((a) => (
                      <tr key={a.account_no}>
                        <td className="mono">{a.account_no}</td>
                        <td style={{ textTransform: 'capitalize' }}>{a.type}</td>
                        <td className="text-right" style={{ fontWeight: 600 }}>{formatMoney(a.available_balance, a.currency_code)}</td>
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
              <span>Recent payments</span>
              <Link to="/payments" className="btn btn-secondary btn-sm">All payments</Link>
            </div>
            {payments.length === 0 ? (
              <div className="empty-state">No transfers sent yet. Start a payment whenever you are ready.</div>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr><th>Date</th><th>Recipient</th><th>Purpose</th><th className="text-right">Amount</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {payments.map((p) => (
                      <tr key={p.payment_id}>
                        <td>{formatDateTime(p.created_at)}</td>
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

        <div className="stack">
          <section className="card">
            <div className="card-title">
              <span>Primary card</span>
              <Link to="/cards" className="btn btn-secondary btn-sm">All cards</Link>
            </div>
            {cards.length === 0 ? (
              <div className="stack" style={{ gap: 12 }}>
                <img src="/omonbank-card-hero.jpg" alt="OmonBank Private Banking card" className="card-promo-img" />
                <div className="text-muted" style={{ fontSize: '0.88rem' }}>
                  No issued cards yet. Request a virtual or physical debit or credit card linked to your account.
                </div>
                <Link to="/cards" className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-start' }}>
                  Request a card
                </Link>
              </div>
            ) : (
              <BankCard card={cards[0]} />
            )}
          </section>

          <section className="card">
            <div className="card-title">
              <span>Published FX rates</span>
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
                        <td><strong>{r.base_currency} / {r.quote_currency}</strong></td>
                        <td className="text-right mono">{r.buy_rate}</td>
                        <td className="text-right mono">{r.sell_rate}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {loans.length > 0 && (
            <section className="card">
              <div className="card-title">
                <span>Active loans ({loans.length})</span>
                <Link to="/loans" className="btn btn-secondary btn-sm">Schedule</Link>
              </div>
              {loans.slice(0, 2).map((l) => (
                <div key={l.loan_id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0' }}>
                  <span className="mono">Loan #{l.loan_id}</span>
                  <strong>{formatMoney(l.remaining_debt, l.currency_code)} remaining</strong>
                </div>
              ))}
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
