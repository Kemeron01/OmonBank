import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { apiFetch } from '@/lib/api'
import { formatDate, formatDateTime, formatMoney, parseApiError, toMinorUnits } from '@/lib/format'
import type { Account, Card, CardLimit, CardRequest, CardStatusRecord } from '@/types/bank'

const LIMIT_TYPES: CardLimit['limit_type'][] = ['daily', 'monthly', 'online', 'international', 'atm']

export function CardsPage() {
  const qc = useQueryClient()
  const [accountNo, setAccountNo] = useState('')
  const [cardType, setCardType] = useState<'debit' | 'credit'>('debit')
  const [form, setForm] = useState<'virtual' | 'physical'>('virtual')
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null)
  const [limitType, setLimitType] = useState<CardLimit['limit_type']>('daily')
  const [limitAmount, setLimitAmount] = useState('500.00')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const accountsQ = useQuery({ queryKey: ['me-accounts'], queryFn: () => apiFetch<Account[]>('/me/accounts') })
  const cardsQ = useQuery({ queryKey: ['me-cards'], queryFn: () => apiFetch<Card[]>('/me/cards') })
  const reqsQ = useQuery({ queryKey: ['me-card-requests'], queryFn: () => apiFetch<CardRequest[]>('/me/card-requests') })

  const selectedAccount = accountNo || accountsQ.data?.[0]?.account_no || ''
  const activeCard = cardsQ.data?.find((c) => c.card_id === selectedCardId) ?? cardsQ.data?.[0] ?? null
  const historyQ = useQuery({
    queryKey: ['card-history', activeCard?.card_id],
    queryFn: () => apiFetch<CardStatusRecord[]>(`/me/cards/${activeCard!.card_id}/status-history`),
    enabled: Boolean(activeCard?.card_id),
  })

  const requestMut = useMutation({
    mutationFn: () =>
      apiFetch<CardRequest>('/me/card-requests', {
        method: 'POST',
        body: JSON.stringify({
          type: 'new',
          account_no: selectedAccount,
          card_type: cardType,
          form,
        }),
      }),
    onSuccess: (r) => {
      setError('')
      setSuccess(`Card request #${r.request_id} submitted (${r.card_type} ${r.form}).`)
      void qc.invalidateQueries({ queryKey: ['me-card-requests'] })
    },
    onError: (err) => {
      setSuccess('')
      setError(parseApiError(err))
    },
  })

  const statusMut = useMutation({
    mutationFn: ({ cardId, action }: { cardId: string; action: 'activate' | 'freeze' | 'unfreeze' | 'block' }) =>
      apiFetch<Card>(`/me/cards/${cardId}/status`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      }),
    onSuccess: (c) => {
      setError('')
      setSuccess(`Card ${c.masked_number} is now ${c.status}.`)
      void qc.invalidateQueries({ queryKey: ['me-cards'] })
    },
    onError: (err) => setError(parseApiError(err)),
  })

  const limitMut = useMutation({
    mutationFn: () =>
      apiFetch<CardLimit>(`/me/cards/${activeCard!.card_id}/limits/${limitType}`, {
        method: 'PUT',
        body: JSON.stringify({ max_amount: toMinorUnits(limitAmount) }),
      }),
    onSuccess: () => {
      setError('')
      setSuccess(`Updated ${limitType} limit for ${activeCard?.masked_number}.`)
      void qc.invalidateQueries({ queryKey: ['me-cards'] })
    },
    onError: (err) => setError(parseApiError(err)),
  })

  function handleRequest(e: FormEvent) {
    e.preventDefault()
    requestMut.mutate()
  }

  function handleLimit(e: FormEvent) {
    e.preventDefault()
    if (!activeCard) return
    limitMut.mutate()
  }

  const accounts = accountsQ.data ?? []
  const cards = cardsQ.data ?? []
  const reqs = reqsQ.data ?? []

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Cards Operations</h1>
          <p>View virtual & physical cards, manage status, set spending limits, and request new cards.</p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {cards.length > 0 && (
        <div className="grid grid-3">
          {cards.map((c) => {
            const cls = `bank-card ${c.type === 'credit' ? 'credit' : ''} ${c.status === 'frozen' ? 'frozen' : ''} ${c.status === 'blocked' ? 'blocked' : ''}`
            return (
              <div key={c.card_id} onClick={() => setSelectedCardId(c.card_id)} style={{ cursor: 'pointer' }}>
                <div className={cls} style={{ outline: activeCard?.card_id === c.card_id ? '3px solid #2563eb' : undefined }}>
                  <div className="bank-card-row">
                    <span style={{ textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.06em' }}>
                      {c.type} · {c.form}
                    </span>
                    <StatusBadge status={c.status} />
                  </div>
                  <div className="bank-card-number">{c.masked_number}</div>
                  <div className="bank-card-row">
                    <span className="mono">{c.account_no}</span>
                    <span>EXP {formatDate(c.expiry_date)}</span>
                  </div>
                </div>
                <div className="row-actions" style={{ marginTop: 10 }}>
                  {c.status !== 'active' && c.status !== 'blocked' && (
                    <button type="button" className="btn btn-success btn-sm" onClick={() => statusMut.mutate({ cardId: c.card_id, action: c.status === 'frozen' ? 'unfreeze' : 'activate' })}>
                      {c.status === 'frozen' ? 'Unfreeze' : 'Activate'}
                    </button>
                  )}
                  {c.status === 'active' && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => statusMut.mutate({ cardId: c.card_id, action: 'freeze' })}>
                      Freeze
                    </button>
                  )}
                  {c.status !== 'blocked' && (
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => statusMut.mutate({ cardId: c.card_id, action: 'block' })}>
                      Block
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <div className="grid grid-2">
        <section className="card">
          <div className="card-title">Request a New Card</div>
          <form className="form-grid" onSubmit={handleRequest}>
            <div className="field">
              <label htmlFor="cardAcc">Linked Account</label>
              <select id="cardAcc" value={selectedAccount} onChange={(e) => setAccountNo(e.target.value)} required>
                {accounts.length === 0 && <option value="">No accounts available</option>}
                {accounts.map((a) => (
                  <option key={a.account_no} value={a.account_no}>
                    {a.account_no} ({a.currency_code})
                  </option>
                ))}
              </select>
            </div>
            <div className="form-row">
              <div className="field">
                <label htmlFor="cardType">Card Type</label>
                <select id="cardType" value={cardType} onChange={(e) => setCardType(e.target.value as 'debit' | 'credit')}>
                  <option value="debit">Debit</option>
                  <option value="credit">Credit</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="cardForm">Form</label>
                <select id="cardForm" value={form} onChange={(e) => setForm(e.target.value as 'virtual' | 'physical')}>
                  <option value="virtual">Virtual</option>
                  <option value="physical">Physical</option>
                </select>
              </div>
            </div>
            <button type="submit" className="btn btn-primary" disabled={!selectedAccount || requestMut.isPending}>
              {requestMut.isPending ? 'Submitting...' : 'Request Card'}
            </button>
          </form>
        </section>

        <section className="card">
          <div className="card-title">Spending Limits {activeCard ? `— ${activeCard.masked_number}` : ''}</div>
          {!activeCard ? (
            <div className="empty-state">You have no issued cards yet. Request one to configure limits.</div>
          ) : (
            <div className="stack">
              <form className="form-grid" onSubmit={handleLimit}>
                <div className="form-row">
                  <div className="field">
                    <label htmlFor="limType">Limit Type</label>
                    <select id="limType" value={limitType} onChange={(e) => setLimitType(e.target.value as CardLimit['limit_type'])}>
                      {LIMIT_TYPES.map((lt) => (
                        <option key={lt} value={lt}>{lt}</option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="limAmt">Max Amount</label>
                    <input id="limAmt" type="number" step="0.01" min="0.01" required value={limitAmount} onChange={(e) => setLimitAmount(e.target.value)} />
                  </div>
                </div>
                <button type="submit" className="btn btn-primary" disabled={limitMut.isPending}>
                  {limitMut.isPending ? 'Saving...' : 'Update Limit'}
                </button>
              </form>
              {activeCard.limits.length > 0 && (
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th>Type</th><th className="text-right">Max Amount</th></tr></thead>
                    <tbody>
                      {activeCard.limits.map((l) => (
                        <tr key={l.limit_type}>
                          <td style={{ textTransform: 'capitalize' }}>{l.limit_type}</td>
                          <td className="text-right mono">{formatMoney(l.max_amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      <section className="card">
        <div className="card-title">My Card Requests</div>
        {reqs.length === 0 ? (
          <div className="empty-state">No card requests submitted yet.</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>ID</th><th>Account</th><th>Type</th><th>Form</th><th>Status</th></tr></thead>
              <tbody>
                {reqs.map((r) => (
                  <tr key={r.request_id}>
                    <td className="mono">{r.request_id}</td>
                    <td className="mono">{r.account_no}</td>
                    <td style={{ textTransform: 'capitalize' }}>{r.card_type}</td>
                    <td style={{ textTransform: 'capitalize' }}>{r.form}</td>
                    <td><StatusBadge status={r.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {activeCard && (
        <section className="card">
          <div className="card-title">Status History — {activeCard.masked_number}</div>
          {(historyQ.data ?? []).length === 0 ? (
            <div className="empty-state">No status changes recorded yet.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Date</th><th>Status</th><th>Reason</th></tr></thead>
                <tbody>
                  {(historyQ.data ?? []).map((h, i) => (
                    <tr key={`${h.changed_at}-${i}`}>
                      <td>{formatDateTime(h.changed_at)}</td>
                      <td><StatusBadge status={h.status} /></td>
                      <td>{h.reason || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  )
}
