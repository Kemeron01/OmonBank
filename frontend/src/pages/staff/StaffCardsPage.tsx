import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { apiFetch } from '@/lib/api'
import { formatDate, formatMoney, parseApiError, toMinorUnits } from '@/lib/format'
import type { Card, CardRequest, Page, Transaction } from '@/types/bank'

export function StaffCardsPage() {
  const qc = useQueryClient()
  const [lookupId, setLookupId] = useState('')
  const [lookedCard, setLookedCard] = useState<Card | null>(null)
  const [simCardId, setSimCardId] = useState('')
  const [simAmount, setSimAmount] = useState('25.00')
  const [simShop, setSimShop] = useState('Korzinka Supermarket')
  const [simOnline, setSimOnline] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const reqsQ = useQuery({
    queryKey: ['staff-card-reqs'],
    queryFn: () => apiFetch<Page<CardRequest>>('/staff/card-requests?limit=50'),
  })

  const decideMut = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'approved' | 'rejected' }) =>
      apiFetch(`/staff/card-requests/${id}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      }),
    onSuccess: (_, v) => {
      setError('')
      setSuccess(`Card request #${v.id} ${v.decision}.`)
      void qc.invalidateQueries({ queryKey: ['staff-card-reqs'] })
    },
    onError: (err) => setError(parseApiError(err)),
  })

  const lookupMut = useMutation({
    mutationFn: () => apiFetch<Card>(`/staff/cards/${lookupId.trim()}`),
    onSuccess: (c) => {
      setError('')
      setLookedCard(c)
    },
    onError: (err) => {
      setLookedCard(null)
      setError(parseApiError(err))
    },
  })

  const cardStatusMut = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'activate' | 'freeze' | 'unfreeze' | 'block' }) =>
      apiFetch<Card>(`/staff/cards/${id}/status`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      }),
    onSuccess: (c) => {
      setError('')
      setLookedCard(c)
      setSuccess(`Card #${c.card_id} is now ${c.status}.`)
    },
    onError: (err) => setError(parseApiError(err)),
  })

  const simMut = useMutation({
    mutationFn: () =>
      apiFetch<Transaction>('/staff/simulator/card-payments', {
        method: 'POST',
        body: JSON.stringify({
          card_id: simCardId.trim(),
          amount: toMinorUnits(simAmount),
          shop: simShop.trim(),
          is_online: simOnline,
        }),
      }),
    onSuccess: (tx) => {
      setError('')
      setSuccess(`Simulated card payment #${tx.transaction_id} (${formatMoney(tx.amount, tx.currency_code)}) — status: ${tx.status}.`)
    },
    onError: (err) => setError(parseApiError(err)),
  })

  function handleLookup(e: FormEvent) {
    e.preventDefault()
    if (lookupId.trim()) lookupMut.mutate()
  }

  function handleSim(e: FormEvent) {
    e.preventDefault()
    if (simCardId.trim()) simMut.mutate()
  }

  const reqs = reqsQ.data?.items ?? []

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Cards Operations</h1>
          <p>Approve card requests, look up and control issued cards, and simulate card purchases for demos.</p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <section className="card">
        <div className="card-title">Card Requests Queue ({reqsQ.data?.total ?? 0})</div>
        {reqs.length === 0 ? (
          <div className="empty-state">No card requests in queue.</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>ID</th><th>Account</th><th>Request</th><th>Card</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {reqs.map((r) => (
                  <tr key={r.request_id}>
                    <td className="mono">{r.request_id}</td>
                    <td className="mono">{r.account_no}</td>
                    <td style={{ textTransform: 'capitalize' }}>{r.type}</td>
                    <td style={{ textTransform: 'capitalize' }}>{r.card_type} · {r.form}</td>
                    <td><StatusBadge status={r.status} /></td>
                    <td>
                      {r.status === 'pending' && (
                        <div className="row-actions">
                          <button type="button" className="btn btn-success btn-sm" onClick={() => decideMut.mutate({ id: r.request_id, decision: 'approved' })}>Approve</button>
                          <button type="button" className="btn btn-danger btn-sm" onClick={() => decideMut.mutate({ id: r.request_id, decision: 'rejected' })}>Reject</button>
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
          <div className="card-title">Lookup & Control Card</div>
          <form className="form-row" onSubmit={handleLookup} style={{ alignItems: 'end', marginBottom: 14 }}>
            <div className="field">
              <label htmlFor="cardLookup">Card ID</label>
              <input id="cardLookup" required value={lookupId} onChange={(e) => setLookupId(e.target.value)} placeholder="e.g. 1" />
            </div>
            <button type="submit" className="btn btn-primary" disabled={lookupMut.isPending}>Lookup Card</button>
          </form>

          {lookedCard && (
            <div className="stack" style={{ gap: 10, fontSize: '0.9rem' }}>
              <div><strong>{lookedCard.masked_number}</strong> · <StatusBadge status={lookedCard.status} /></div>
              <div>Account: <span className="mono">{lookedCard.account_no}</span> · {lookedCard.type} {lookedCard.form} · Exp {formatDate(lookedCard.expiry_date)}</div>
              <div className="row-actions">
                <button type="button" className="btn btn-success btn-sm" onClick={() => cardStatusMut.mutate({ id: lookedCard.card_id, action: 'activate' })}>Activate</button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => cardStatusMut.mutate({ id: lookedCard.card_id, action: 'freeze' })}>Freeze</button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => cardStatusMut.mutate({ id: lookedCard.card_id, action: 'unfreeze' })}>Unfreeze</button>
                <button type="button" className="btn btn-danger btn-sm" onClick={() => cardStatusMut.mutate({ id: lookedCard.card_id, action: 'block' })}>Block</button>
              </div>
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-title">Card Payment Simulator (Admin Demo)</div>
          <form className="form-grid" onSubmit={handleSim}>
            <div className="form-row">
              <div className="field">
                <label htmlFor="simCard">Card ID</label>
                <input id="simCard" required value={simCardId} onChange={(e) => setSimCardId(e.target.value)} placeholder="1" />
              </div>
              <div className="field">
                <label htmlFor="simAmt">Amount</label>
                <input id="simAmt" type="number" step="0.01" min="0.01" required value={simAmount} onChange={(e) => setSimAmount(e.target.value)} />
              </div>
            </div>
            <div className="form-row">
              <div className="field">
                <label htmlFor="simShop">Merchant / Shop</label>
                <input id="simShop" required value={simShop} onChange={(e) => setSimShop(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="simType">Channel</label>
                <select id="simType" value={simOnline ? 'online' : 'pos'} onChange={(e) => setSimOnline(e.target.value === 'online')}>
                  <option value="online">Online</option>
                  <option value="pos">In-store (POS)</option>
                </select>
              </div>
            </div>
            <button type="submit" className="btn btn-primary" disabled={simMut.isPending}>
              {simMut.isPending ? 'Simulating...' : 'Simulate Card Purchase'}
            </button>
          </form>
        </section>
      </div>
    </div>
  )
}
