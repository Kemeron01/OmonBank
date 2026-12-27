import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { apiFetch } from '@/lib/api'
import { formatDateTime, formatMoney, parseApiError, toMinorUnits } from '@/lib/format'
import type { FraudAlert, InvestigationCase, MonitoringRule, Page } from '@/types/bank'

export function StaffMonitoringPage() {
  const qc = useQueryClient()
  const [ruleType, setRuleType] = useState<'amount' | 'count'>('amount')
  const [ruleMax, setRuleMax] = useState('5000.00')
  const [selectedAlertIds, setSelectedAlertIds] = useState<string[]>([])
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const rulesQ = useQuery({ queryKey: ['staff-rules'], queryFn: () => apiFetch<MonitoringRule[]>('/staff/monitoring-rules') })
  const alertsQ = useQuery({ queryKey: ['staff-alerts'], queryFn: () => apiFetch<Page<FraudAlert>>('/staff/fraud-alerts?limit=50') })
  const casesQ = useQuery({ queryKey: ['staff-cases'], queryFn: () => apiFetch<Page<InvestigationCase>>('/staff/investigation-cases?limit=50') })

  const addRuleMut = useMutation({
    mutationFn: () =>
      apiFetch<MonitoringRule>('/staff/monitoring-rules', {
        method: 'POST',
        body: JSON.stringify({
          type: ruleType,
          max_value: ruleType === 'amount' ? toMinorUnits(ruleMax) : Math.max(1, Number.parseInt(ruleMax, 10) || 1),
        }),
      }),
    onSuccess: (r) => {
      setError('')
      setSuccess(`Monitoring rule #${r.rule_id} (${r.type}) created.`)
      void qc.invalidateQueries({ queryKey: ['staff-rules'] })
    },
    onError: (err) => setError(parseApiError(err)),
  })

  const openCaseMut = useMutation({
    mutationFn: () =>
      apiFetch<InvestigationCase>('/staff/investigation-cases', {
        method: 'POST',
        body: JSON.stringify({ alert_ids: selectedAlertIds }),
      }),
    onSuccess: (c) => {
      setError('')
      setSuccess(`Investigation case #${c.case_id} opened.`)
      setSelectedAlertIds([])
      void qc.invalidateQueries({ queryKey: ['staff-cases'] })
      void qc.invalidateQueries({ queryKey: ['staff-alerts'] })
    },
    onError: (err) => setError(parseApiError(err)),
  })

  const decideMut = useMutation({
    mutationFn: ({ caseId, decision }: { caseId: string; decision: 'release' | 'block' }) =>
      apiFetch<InvestigationCase>(`/staff/investigation-cases/${caseId}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      }),
    onSuccess: (c) => {
      setError('')
      setSuccess(`Investigation case #${c.case_id} closed with decision: ${c.decision}.`)
      void qc.invalidateQueries({ queryKey: ['staff-cases'] })
      void qc.invalidateQueries({ queryKey: ['staff-alerts'] })
    },
    onError: (err) => setError(parseApiError(err)),
  })

  function handleAddRule(e: FormEvent) {
    e.preventDefault()
    addRuleMut.mutate()
  }

  function toggleAlert(id: string) {
    setSelectedAlertIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const rules = rulesQ.data ?? []
  const alerts = alertsQ.data?.items ?? []
  const cases = casesQ.data?.items ?? []

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Transaction Monitoring & Fraud</h1>
          <p>Configure velocity & amount rules, inspect fraud alerts, and resolve investigation cases.</p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="grid grid-2">
        <section className="card">
          <div className="card-title">Monitoring Rules ({rules.length})</div>
          <div className="table-wrap" style={{ marginBottom: 14 }}>
            <table className="table">
              <thead><tr><th>Rule ID</th><th>Type</th><th className="text-right">Threshold</th></tr></thead>
              <tbody>
                {rules.map((r) => (
                  <tr key={r.rule_id}>
                    <td className="mono">{r.rule_id}</td>
                    <td style={{ textTransform: 'capitalize' }}>{r.type}</td>
                    <td className="text-right mono">
                      {r.type === 'amount' ? formatMoney(r.max_value, 'USD') : `${r.max_value} tx / window`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <form className="form-row" onSubmit={handleAddRule} style={{ alignItems: 'end' }}>
            <div className="field">
              <label htmlFor="rType">New Rule Type</label>
              <select id="rType" value={ruleType} onChange={(e) => setRuleType(e.target.value as 'amount' | 'count')}>
                <option value="amount">Amount (USD)</option>
                <option value="count">Velocity Count</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="rMax">{ruleType === 'amount' ? 'Max USD' : 'Max Count'}</label>
              <input id="rMax" required value={ruleMax} onChange={(e) => setRuleMax(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary" disabled={addRuleMut.isPending}>Add Rule</button>
          </form>
        </section>

        <section className="card">
          <div className="card-title">
            <span>Fraud Alerts ({alerts.length})</span>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={selectedAlertIds.length === 0 || openCaseMut.isPending}
              onClick={() => openCaseMut.mutate()}
            >
              Open Case ({selectedAlertIds.length})
            </button>
          </div>
          {alerts.length === 0 ? (
            <div className="empty-state">No fraud alerts triggered yet.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th></th><th>Alert</th><th>Tx</th><th>Level</th><th>Case</th><th>Date</th></tr></thead>
                <tbody>
                  {alerts.map((a) => (
                    <tr key={a.alert_id}>
                      <td>
                        {!a.case_id && (
                          <input type="checkbox" checked={selectedAlertIds.includes(a.alert_id)} onChange={() => toggleAlert(a.alert_id)} />
                        )}
                      </td>
                      <td className="mono">{a.alert_id}</td>
                      <td className="mono">{a.transaction_id}</td>
                      <td><StatusBadge status={a.alert_level} /></td>
                      <td className="mono">{a.case_id ?? '—'}</td>
                      <td>{formatDateTime(a.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <section className="card">
        <div className="card-title">Investigation Cases ({cases.length})</div>
        {cases.length === 0 ? (
          <div className="empty-state">No investigation cases opened yet.</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Case ID</th><th>Analyst</th><th>Alerts</th><th>Status</th><th>Decision</th><th></th></tr></thead>
              <tbody>
                {cases.map((c) => (
                  <tr key={c.case_id}>
                    <td className="mono">{c.case_id}</td>
                    <td className="mono">Emp #{c.employee_id}</td>
                    <td>{c.alerts.map((a) => `#${a.alert_id}`).join(', ') || '—'}</td>
                    <td><StatusBadge status={c.status} /></td>
                    <td>{c.decision ? <StatusBadge status={c.decision} /> : '—'}</td>
                    <td>
                      {c.status === 'open' && (
                        <div className="row-actions">
                          <button type="button" className="btn btn-success btn-sm" onClick={() => decideMut.mutate({ caseId: c.case_id, decision: 'release' })}>Release</button>
                          <button type="button" className="btn btn-danger btn-sm" onClick={() => decideMut.mutate({ caseId: c.case_id, decision: 'block' })}>Block</button>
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
    </div>
  )
}
