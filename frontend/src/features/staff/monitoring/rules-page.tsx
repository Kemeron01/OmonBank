import { IconAdjustmentsHorizontal, IconArrowsExchange, IconCheck, IconCurrencyDollar, IconEdit, IconGauge, IconPlus } from '@tabler/icons-react'
import { useState } from 'react'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Card, Columns, Item, List } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { Field, SelectField } from '@/components/ui/field'
import { Note } from '@/components/ui/note'
import { Loaded } from '@/components/ui/state'
import { Status } from '@/components/ui/status'
import { Table } from '@/components/ui/table'
import { Tile } from '@/components/ui/tile'
import { ruleNames, ruleText, useRules } from '@/features/staff/monitoring/rule'
import { api } from '@/lib/api'
import { useAction } from '@/lib/data'
import { formatAmount, maskAmount, parseMoney } from '@/lib/format'
import type { Bank } from '@/types/bank'

type Rule = Bank['MonitoringRule']

const levels = [
  { level: 'low', rule: 'Up to 1.5 times above the amount', result: 'The money goes through' },
  { level: 'medium', rule: 'Up to 3 times above the limit', result: 'The money is held' },
  { level: 'high', rule: '3 times and more, or both rules at once', result: 'The money is held' },
]

/** Sums are in cents of USD, numbers of operations are simple numbers. */
function parseValue(type: Rule['type'], text: string) {
  if (type === 'amount') return parseMoney(text)
  return /^\d{1,6}$/.test(text.trim()) ? Number(text) : null
}

export function RulesPage() {
  const rules = useRules()
  const [editing, setEditing] = useState<Rule | null>(null)
  return (
    <Page title="Monitoring rules" text="Every payment is compared with these limits.">
      <Columns side={<><AddRule /><Note kind="warning" title="A new limit works at once">It applies to the next payment. Old alerts stay as they are.</Note></>}>
        <Card title="Active rules" icon={IconAdjustmentsHorizontal}>
          <Loaded query={rules}>
            {(list) => (
              <List>
                {list.map((rule) => (
                  <Item key={rule.rule_id} lead={<Tile icon={rule.type === 'amount' ? IconCurrencyDollar : IconArrowsExchange} tone={rule.type === 'amount' ? 'blue' : 'violet'} />} title={ruleNames[rule.type]} text={`${ruleText(rule)} • Rule No. ${rule.rule_id}`}>
                    <Button variant="outline" size="sm" onClick={() => setEditing(rule)}><IconEdit />Change</Button>
                  </Item>
                ))}
              </List>
            )}
          </Loaded>
        </Card>
        <Card title="How the level is chosen" icon={IconGauge}>
          <Table rows={levels} rowKey={(row) => row.level} columns={[{ title: 'Level', cell: (row) => <Status value={row.level} /> }, { title: 'Rule', cell: (row) => row.rule }, { title: 'What happens', cell: (row) => row.result }]} />
        </Card>
      </Columns>
      <Dialog open={editing !== null} onClose={() => setEditing(null)} title="Change the rule" text={editing ? ruleNames[editing.type] : undefined}>
        {editing && <ChangeRule rule={editing} onDone={() => setEditing(null)} />}
      </Dialog>
    </Page>
  )
}

function ChangeRule({ rule, onDone }: { rule: Rule; onDone: () => void }) {
  const [text, setText] = useState(rule.type === 'amount' ? formatAmount(rule.max_value, 'USD') : String(rule.max_value))
  const value = parseValue(rule.type, text)
  const save = useAction((max_value: number) => api(`/staff/monitoring-rules/${rule.rule_id}`, { method: 'PATCH', body: { max_value } }), { success: 'The rule is changed.', onDone })
  return (
    <form className="flex flex-col gap-5" onSubmit={(event) => { event.preventDefault(); if (value) save.mutate(value) }}>
      <Field label="Maximum" required autoFocus inputMode="decimal" mask={maskAmount} suffix={rule.type === 'amount' ? 'USD' : 'operations'} value={text} onChange={setText} error={save.fields.max_value} />
      <div className="flex justify-end gap-3">
        <Button variant="outline" onClick={onDone}>Cancel</Button>
        <Button type="submit" disabled={!value} busy={save.isPending}><IconCheck />Save</Button>
      </div>
    </form>
  )
}

function AddRule() {
  const [type, setType] = useState<Rule['type']>('amount')
  const [text, setText] = useState('')
  const value = parseValue(type, text)
  const add = useAction((body: Bank['MonitoringRuleCreate']) => api('/staff/monitoring-rules', { method: 'POST', body }), { success: 'The rule is added.', onDone: () => setText('') })
  return (
    <Card title="Add a rule" icon={IconPlus}>
      <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); if (value) add.mutate({ type, max_value: value }) }}>
        <SelectField label="Type" value={type} onChange={(next) => { setType(next as Rule['type']); setText('') }} choices={[{ value: 'amount', title: ruleNames.amount }, { value: 'count', title: ruleNames.count }]} />
        <Field label="Maximum" required inputMode="decimal" mask={maskAmount} suffix={type === 'amount' ? 'USD' : 'operations'} value={text} onChange={setText} error={add.fields.max_value} />
        <Button type="submit" full disabled={!value} busy={add.isPending}><IconPlus />Add rule</Button>
      </form>
    </Card>
  )
}
