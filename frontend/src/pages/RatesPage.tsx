import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { apiFetch } from '@/lib/api'
import { formatDateTime } from '@/lib/format'
import type { ExchangeRate } from '@/types/bank'

export function RatesPage() {
  const ratesQ = useQuery({ queryKey: ['exchange-rates'], queryFn: () => apiFetch<ExchangeRate[]>('/exchange-rates') })
  const [pairIdx, setPairIdx] = useState(0)
  const [amount, setAmount] = useState('100')

  const rates = ratesQ.data ?? []
  const selected = rates[pairIdx] ?? null
  const numAmt = Number.parseFloat(amount) || 0
  const buyConverted = selected ? (numAmt * Number.parseFloat(selected.buy_rate)).toLocaleString('en-US', { maximumFractionDigits: 2 }) : '0.00'
  const sellConverted = selected ? (numAmt * Number.parseFloat(selected.sell_rate)).toLocaleString('en-US', { maximumFractionDigits: 2 }) : '0.00'

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Treasury & FX Rates</h1>
          <p>Official published currency exchange rates for Omon Bank multi-currency accounts.</p>
        </div>
      </div>

      <div className="grid grid-2">
        <section className="card">
          <div className="card-title">Published Exchange Rates</div>
          {rates.length === 0 ? (
            <div className="empty-state">No exchange rates published yet.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr><th>Pair</th><th className="text-right">Buy Rate</th><th className="text-right">Sell Rate</th><th>Valid From</th></tr>
                </thead>
                <tbody>
                  {rates.map((r, idx) => (
                    <tr
                      key={`${r.base_currency}-${r.quote_currency}`}
                      onClick={() => setPairIdx(idx)}
                      style={{ cursor: 'pointer', background: idx === pairIdx ? 'var(--primary-soft)' : undefined }}
                    >
                      <td><strong>{r.base_currency} / {r.quote_currency}</strong></td>
                      <td className="text-right mono">{r.buy_rate}</td>
                      <td className="text-right mono">{r.sell_rate}</td>
                      <td>{formatDateTime(r.valid_from)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-title">Currency Converter</div>
          {!selected ? (
            <div className="empty-state">Select an exchange rate pair to convert.</div>
          ) : (
            <div className="form-grid">
              <div className="field">
                <label htmlFor="convPair">Currency Pair</label>
                <select id="convPair" value={pairIdx} onChange={(e) => setPairIdx(Number(e.target.value))}>
                  {rates.map((r, idx) => (
                    <option key={`${r.base_currency}-${r.quote_currency}`} value={idx}>
                      {r.base_currency} → {r.quote_currency}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="convAmt">Amount ({selected.base_currency})</label>
                <input id="convAmt" type="number" step="0.01" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </div>
              <div className="grid grid-2">
                <div className="kpi">
                  <div className="kpi-label">At Buy Rate ({selected.buy_rate})</div>
                  <div className="kpi-value" style={{ fontSize: '1.3rem' }}>{buyConverted} {selected.quote_currency}</div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">At Sell Rate ({selected.sell_rate})</div>
                  <div className="kpi-value" style={{ fontSize: '1.3rem' }}>{sellConverted} {selected.quote_currency}</div>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
