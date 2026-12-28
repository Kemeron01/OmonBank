import { IconPercentage, IconPlus } from '@tabler/icons-react'
import { useState } from 'react'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Card, Columns } from '@/components/ui/card'
import { Field, Pair, SelectField } from '@/components/ui/field'
import { Note } from '@/components/ui/note'
import { Loaded } from '@/components/ui/state'
import { Lead, Table } from '@/components/ui/table'
import { CurrencyMark } from '@/features/payments/rates-card'
import { useTariffs } from '@/features/loans/loan'
import { api } from '@/lib/api'
import { useAction, useApi } from '@/lib/data'
import { formatMoney, formatPercent, maskAmount, parseMoney } from '@/lib/format'
import type { Bank } from '@/types/bank'

// tariffs page
export function TariffsPage() {
  const tariffs = useTariffs()
  return (
    <Page title="Loan tariffs" text="Offers that customers see.">
      <Columns side={<><AddTariff /><Note title="Old loans keep their terms">A tariff cannot be changed. Add a new one instead.</Note></>}>
        <Card title="Tariffs" icon={IconPercentage}>
          <Loaded query={tariffs}>
            {(list) => (
              <Table
                rows={list}
                rowKey={(row) => row.tariff_id}
                columns={[
                  { title: 'Currency', cell: (row) => <Lead icon={<CurrencyMark currency={row.currency_code} />} title={row.currency_code} text={`No. ${row.tariff_id}`} /> },
                  { title: 'Interest', right: true, cell: (row) => formatPercent(row.interest_rate) },
                  { title: 'Up to', right: true, cell: (row) => formatMoney(row.max_amount, row.currency_code) },
                  { title: 'Term', cell: (row) => `${row.term} months` },
                  { title: 'Late fee', right: true, cell: (row) => formatMoney(row.late_fee, row.currency_code) },
                ]}
              />
            )}
          </Loaded>
        </Card>
      </Columns>
    </Page>
  )
}

const empty = { interest: '', max: '', term: '12', fee: '' }

// add tariff
function AddTariff() {
  const currencies = useApi<Bank['Currency'][]>('/currencies')
  const [currency, setCurrency] = useState('UZS')
  const [form, setForm] = useState(empty)
  const add = useAction((body: Bank['LoanTariffCreate']) => api('/staff/loan-tariffs', { method: 'POST', body }), { success: 'The tariff is added.', onDone: () => setForm(empty) })
  const max = parseMoney(form.max)
  const fee = parseMoney(form.fee)
  const bind = (name: keyof typeof empty, error: string) => ({ value: form[name], onChange: (value: string) => setForm((old) => ({ ...old, [name]: value })), error: add.fields[error], required: true })
  return (
    <Card title="Add a tariff" icon={IconPlus}>
      <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); if (max !== null && fee !== null) add.mutate({ currency_code: currency, interest_rate: form.interest.trim(), max_amount: max, term: Number(form.term), late_fee: fee }) }}>
        <SelectField label="Currency" value={currency} onChange={setCurrency} choices={(currencies.data ?? []).map((item) => ({ value: item.currency_code, title: `${item.currency_code}, ${item.name}` }))} />
        <Field label="Maximum amount" inputMode="decimal" mask={maskAmount} placeholder="0.00" suffix={currency} {...bind('max', 'max_amount')} />
        <Pair>
          <Field label="Interest" inputMode="decimal" pattern="\d{1,3}(\.\d{1,4})?" suffix="%" {...bind('interest', 'interest_rate')} />
          <Field label="Term" type="number" min={1} max={360} suffix="mo." {...bind('term', 'term')} />
        </Pair>
        <Field label="Late fee" inputMode="decimal" mask={maskAmount} placeholder="0.00" suffix={currency} {...bind('fee', 'late_fee')} />
        <Button type="submit" full disabled={max === null || fee === null} busy={add.isPending}><IconPlus />Add tariff</Button>
      </form>
    </Card>
  )
}
