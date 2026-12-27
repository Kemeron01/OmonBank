import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { apiFetch } from '@/lib/api'
import { formatDateTime, parseApiError } from '@/lib/format'
import type { Page, SpreadConfig, StaffRateRecord } from '@/types/bank'

export function StaffTreasuryPage() {
  const qc = useQueryClient()
  const [base, setBase] = useState('USD')
  const [quote, setQuote] = useState('UZS')
  const [buyRate, setBuyRate] = useState('12650.0000')
  const [sellRate, setSellRate] = useState('12750.0000')
  const [buySpread, setBuySpread] = useState('0.50')
  const [sellSpread, setSellSpread] = useState('0.50')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const ratesQ = useQuery({
    queryKey: ['staff-rates'],
    queryFn: () => apiFetch<Page<StaffRateRecord>>('/staff/exchange-rates?limit=50'),
  })
  const spreadsQ = useQuery({
    queryKey: ['staff-spreads'],
    queryFn: () => apiFetch<SpreadConfig[]>('/staff/spreads'),
  })

  const refreshMut = useMutation({
    mutationFn: () => apiFetch<StaffRateRecord[]>('/staff/exchange-rates/refresh', { method: 'POST' }),
    onSuccess: (list) => {
      setError('')
      setSuccess(`Refreshed ${list.length} exchange rate(s) from market feed.`)
      void qc.invalidateQueries({ queryKey: ['staff-rates'] })
      void qc.invalidateQueries({ queryKey: ['exchange-rates'] })
    },
    onError: (err) => setError(parseApiError(err)),
  })

  const overrideMut = useMutation({
    mutationFn: () =>
      apiFetch<StaffRateRecord>('/staff/exchange-rates/override', {
        method: 'POST',
        body: JSON.stringify({
          base_currency: base,
          quote_currency: quote,
          buy_rate: buyRate.trim(),
          sell_rate: sellRate.trim(),
        }),
      }),
    onSuccess: (r) => {
      setError('')
      setSuccess(`Manual rate override #${r.rate_id} created (${r.status}).`)
      void qc.invalidateQueries({ queryKey: ['staff-rates'] })
    },
    onError: (err) => setError(parseApiError(err)),
  })

  const decideMut = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'approved' | 'rejected' }) =>
      apiFetch<StaffRateRecord>(`/staff/exchange-rates/${id}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      }),
    onSuccess: (r) => {
      setError('')
      setSuccess(`Rate #${r.rate_id} is now ${r.status}.`)
      void qc.invalidateQueries({ queryKey: ['staff-rates'] })
      void qc.invalidateQueries({ queryKey: ['exchange-rates'] })
    },
    onError: (err) => setError(parseApiError(err)),
  })

  const addSpreadMut = useMutation({
    mutationFn: () =>
      apiFetch<SpreadConfig>('/staff/spreads', {
        method: 'POST',
        body: JSON.stringify({ buy_spread: buySpread.trim(), sell_spread: sellSpread.trim() }),
      }),
    onSuccess: (s) => {
      setError('')
      setSuccess(`New spread #${s.spread_id} saved (${s.buy_spread}% / ${s.sell_spread}%).`)
      void qc.invalidateQueries({ queryKey: ['staff-spreads'] })
    },
    onError: (err) => setError(parseApiError(err)),
  })

  function handleOverride(e: FormEvent) {
    e.preventDefault()
    overrideMut.mutate()
  }

  function handleSpread(e: FormEvent) {
    e.preventDefault()
    addSpreadMut.mutate()
  }

  const rates = ratesQ.data?.items ?? []
  const spreads = spreadsQ.data ?? []

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Treasury & FX Rates</h1>
          <p>Refresh market feeds, configure buy/sell spreads, enter manual overrides, and approve rates (CFO).</p>
        </div>
        <button type="button" className="btn btn-primary" disabled={refreshMut.isPending} onClick={() => refreshMut.mutate()}>
          {refreshMut.isPending ? 'Refreshing...' : 'Refresh from FX Feed'}
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="grid grid-2">
        <section className="card">
          <div className="card-title">Manual Rate Override</div>
          <form className="form-grid" onSubmit={handleOverride}>
            <div className="form-row">
              <div className="field">
                <label htmlFor="oBase">Base</label>
                <select id="oBase" value={base} onChange={(e) => setBase(e.target.value)}>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="UZS">UZS</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="oQuote">Quote</label>
                <select id="oQuote" value={quote} onChange={(e) => setQuote(e.target.value)}>
                  <option value="UZS">UZS</option>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                </select>
              </div>
            </div>
            <div className="form-row">
              <div className="field">
                <label htmlFor="oBuy">Buy Rate</label>
                <input id="oBuy" required value={buyRate} onChange={(e) => setBuyRate(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="oSell">Sell Rate</label>
                <input id="oSell" required value={sellRate} onChange={(e) => setSellRate(e.target.value)} />
              </div>
            </div>
            <button type="submit" className="btn btn-primary" disabled={overrideMut.isPending}>Submit Manual Override</button>
          </form>
        </section>

        <section className="card">
          <div className="card-title">Spread Configuration ({spreads.length})</div>
          <form className="form-row" onSubmit={handleSpread} style={{ alignItems: 'end', marginBottom: 14 }}>
            <div className="field">
              <label htmlFor="bSpr">Buy Spread (%)</label>
              <input id="bSpr" required value={buySpread} onChange={(e) => setBuySpread(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="sSpr">Sell Spread (%)</label>
              <input id="sSpr" required value={sellSpread} onChange={(e) => setSellSpread(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary" disabled={addSpreadMut.isPending}>Add Spread</button>
          </form>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>ID</th><th className="text-right">Buy</th><th className="text-right">Sell</th><th>Valid From</th></tr></thead>
              <tbody>
                {spreads.slice(0, 5).map((s) => (
                  <tr key={s.spread_id}>
                    <td className="mono">{s.spread_id}</td>
                    <td className="text-right mono">{s.buy_spread}%</td>
                    <td className="text-right mono">{s.sell_spread}%</td>
                    <td>{formatDateTime(s.valid_from)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="card">
        <div className="card-title">All Exchange Rates & History ({ratesQ.data?.total ?? 0})</div>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>ID</th><th>Pair</th><th className="text-right">Buy</th><th className="text-right">Sell</th><th>Override</th><th>Valid From</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {rates.map((r) => (
                <tr key={r.rate_id}>
                  <td className="mono">{r.rate_id}</td>
                  <td><strong>{r.base_currency}/{r.quote_currency}</strong></td>
                  <td className="text-right mono">{r.buy_rate}</td>
                  <td className="text-right mono">{r.sell_rate}</td>
                  <td>{r.is_override ? 'Manual' : 'Feed'}</td>
                  <td>{formatDateTime(r.valid_from)}</td>
                  <td><StatusBadge status={r.status} /></td>
                  <td>
                    {r.status === 'pending' && (
                      <div className="row-actions">
                        <button type="button" className="btn btn-success btn-sm" onClick={() => decideMut.mutate({ id: r.rate_id, decision: 'approved' })}>Approve</button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => decideMut.mutate({ id: r.rate_id, decision: 'rejected' })}>Reject</button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
