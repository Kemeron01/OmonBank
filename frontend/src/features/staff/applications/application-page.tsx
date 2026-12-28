import { IconArrowRight, IconCheck, IconClockHour4, IconFileDescription, IconHistory, IconRefresh, IconSearch, IconShieldCheck, IconUsersGroup, IconWorld, IconX } from '@tabler/icons-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Card, Columns, Facts, Item, List } from '@/components/ui/card'
import { Confirm } from '@/components/ui/dialog'
import { Note } from '@/components/ui/note'
import { Loaded } from '@/components/ui/state'
import { Status } from '@/components/ui/status'
import { Avatar, Tile } from '@/components/ui/tile'
import { ApplicationStage } from '@/features/staff/applications/application-stage'
import { documentNames, nameOf } from '@/features/profile/customer'
import { api } from '@/lib/api'
import { useSession } from '@/lib/auth'
import { cn } from '@/lib/cn'
import { useAction, useApi } from '@/lib/data'
import { formatDate, formatDateTime, formatDocument, formatPhone, formatRegistration, label, today } from '@/lib/format'
import type { Bank } from '@/types/bank'

type Details = Bank['ApplicationDetails']

// application page
export function ApplicationPage({ part }: { part: 'onboarding' | 'compliance' }) {
  const { id } = useParams()
  const details = useApi<Details>(`/staff/registration-applications/${id}`)
  const kind = details.data?.customer.type === 'corporate' ? 'Know your business (KYB).' : 'Know your customer (KYC).'
  return (
    <Page title={part === 'onboarding' ? 'Check the application' : 'Compliance decision'} text={part === 'onboarding' ? 'Compare the data with the document.' : details.data && kind} back={`/staff/${part}`}>
      <Loaded query={details} lines={6}>
        {(data) => (
          <Columns side={part === 'onboarding' ? <DataCheck details={data} /> : <Decision details={data} />}>
            <CustomerData details={data} />
            {part === 'compliance' && <Screening details={data} />}
            {part === 'compliance' && <Risk details={data} />}
          </Columns>
        )}
      </Loaded>
    </Page>
  )
}

// customer data
function CustomerData({ details: { application, customer, documents, verifications } }: { details: Details }) {
  const person = customer.type === 'individual'
  return (
    <>
      <Card className="gap-2">
        <Item lead={<Avatar name={nameOf(customer)} large />} title={nameOf(customer)} text={`${person ? 'Individual' : 'Company'} • Customer No. ${customer.customer_id}`}>
          <ApplicationStage status={application.status} check={verifications.at(-1)?.result} />
        </Item>
        <div className="border-t pt-2">
          <Facts
            rows={[
              person ? ['Birth date', formatDate(customer.birth_date!)] : ['Registration number', formatRegistration(customer.registration_no!)],
              ['Email', customer.email],
              ['Phone', customer.phones.map(formatPhone).join(', ')],
              ['Address', `${customer.address.street}, ${customer.address.city}, ${customer.address.zip}`],
              ['Application', `No. ${application.application_id}, ${label(application.channel)}, ${formatDateTime(application.submitted_at)}`],
            ]}
          />
        </div>
      </Card>
      {customer.owners && customer.owners.length > 0 && (
        <Card title="Owners" icon={IconUsersGroup}><List>{customer.owners.map((owner) => <Item key={owner} lead={<Avatar name={owner} />} title={owner} text="Owner" />)}</List></Card>
      )}
      <Card title="Documents" icon={IconFileDescription}>
        <List>
          {documents.map((document) => {
            const valid = document.expiry_date > today()
            return (
              <Item key={document.document_no} lead={<Tile icon={IconFileDescription} tone="gray" />} title={documentNames[document.type]} text={`${formatDocument(document.document_no)} • ${valid ? 'Valid until' : 'Expired'} ${formatDate(document.expiry_date)}`}>
                {!valid && <Status value="expired" />}
              </Item>
            )
          })}
        </List>
      </Card>
    </>
  )
}

// check data
function DataCheck({ details: { application, verifications } }: { details: Details }) {
  const isAdmin = useSession().data?.department === 'admin'
  const [again, setAgain] = useState(false)
  const last = verifications.at(-1)
  const save = useAction((result: 'passed' | 'failed') => api(`/staff/registration-applications/${application.application_id}/verifications`, { method: 'POST', body: { result } }), {
    success: (_, result) => (result === 'passed' ? 'The check is passed. Compliance decides next.' : 'The check is failed. Compliance decides next.'),
    onDone: () => setAgain(false),
  })
  const ask = !last || again
  return (
    <>
      {application.status === 'submitted' && ask && (
        <Card key="ask" title="Result of the check" icon={IconCheck}>
          <p className="text-muted">Are the data complete, real and the same as in the document?</p>
          <Button full disabled={save.isPending} busy={save.isPending && save.variables === 'passed'} onClick={() => save.mutate('passed')}><IconCheck />Passed</Button>
          <Button full variant="outline" disabled={save.isPending} busy={save.isPending && save.variables === 'failed'} onClick={() => save.mutate('failed')}><IconX />Failed</Button>
        </Card>
      )}
      {application.status === 'submitted' && !ask && (
        <Card key="done" title="The check is done" icon={IconCheck} tone={last.result === 'passed' ? 'green' : 'red'} className="animate-in duration-200 ease-out fade-in-0">
          <Facts rows={[['Result', <Status key="result" value={last.result} />], ['Checked', formatDateTime(last.verified_at)]]} />
          <p className="text-muted">{last.result === 'passed' ? 'Compliance must approve the application now. Until then the customer sees “In review”.' : 'Compliance cannot approve this application. They reject it, and the customer can send a new one.'}</p>
          {isAdmin && <Button asChild full><Link to={`/staff/compliance/${application.application_id}`}>Go to the compliance decision<IconArrowRight /></Link></Button>}
          <Button full variant="outline" onClick={() => setAgain(true)}><IconRefresh />Change the result</Button>
        </Card>
      )}
      <Card title="Check history" icon={IconHistory}>
        {verifications.length === 0 ? <p className="text-muted">No checks yet.</p> : (
          <List>{verifications.toReversed().map((check) => <Item key={check.verification_id} title={`Employee No. ${check.employee_id}`} text={formatDateTime(check.verified_at)}><Status value={check.result} /></Item>)}</List>
        )}
      </Card>
    </>
  )
}

// choice buttons
function Choose<T extends string>({ name, value, options, disabled, onChoose }: { name: string; value?: T | null; options: T[]; disabled: boolean; onChoose: (value: T) => void }) {
  return (
    <div role="group" aria-label={name} className="grid w-full auto-cols-fr grid-flow-col gap-3 sm:w-auto sm:min-w-[220px]">
      {options.map((option) => (
        <button key={option} type="button" aria-pressed={option === value} disabled={disabled} onClick={() => onChoose(option)} className={cn('h-[46px] rounded-xl border px-4 transition-colors disabled:pointer-events-none', option === value ? 'border-blue bg-blue-soft font-semibold text-blue' : 'bg-white font-medium text-body hover:bg-canvas disabled:opacity-45')}>
          {label(option)}
        </button>
      ))}
    </div>
  )
}

// screen customer
function Screening({ details: { application, customer, screenings } }: { details: Details }) {
  const lists = useApi<Bank['Watchlist'][]>('/staff/watchlists')
  const save = useAction((body: { list_id: string; result: 'clear' | 'match' }) => api(`/staff/customers/${customer.customer_id}/screenings`, { method: 'POST', body }))
  return (
    <Card title="Watchlist screening" icon={IconSearch}>
      <Loaded query={lists} lines={2}>
        {(items) => (
          <List>
            {items.map((list) => {
              const last = lastScreening(screenings, list.list_id)
              return (
                <Item key={list.list_id} lead={<Tile icon={list.type === 'pep' ? IconShieldCheck : IconWorld} tone="gray" />} title={list.name} text={last ? `Employee No. ${last.employee_id}, ${formatDateTime(last.screened_at)}` : customer.type === 'corporate' ? 'Search the company and every owner' : 'Search the name and birth date'}>
                  <Choose name={list.name} value={last?.result} options={['clear', 'match']} disabled={application.status !== 'submitted' || save.isPending} onChoose={(result) => save.mutate({ list_id: list.list_id, result })} />
                </Item>
              )
            })}
          </List>
        )}
      </Loaded>
    </Card>
  )
}

// last screening
const lastScreening = (screenings: Bank['Screening'][], listId: string) => screenings.findLast((item) => item.list_id === listId)

// set risk
function Risk({ details: { application, customer } }: { details: Details }) {
  const save = useAction((risk_rating: Bank['RiskRating']) => api(`/staff/customers/${customer.customer_id}/risk-rating`, { method: 'PUT', body: { risk_rating } }), { success: 'The risk rating is saved.' })
  return (
    <Card title="Risk rating" icon={IconShieldCheck}>
      <Choose name="Risk rating" value={customer.risk_rating} options={['low', 'medium', 'high']} disabled={application.status !== 'submitted' || save.isPending} onChoose={save.mutate} />
    </Card>
  )
}

// make decision
function Decision({ details }: { details: Details }) {
  const { application, customer, verifications, screenings, compliance_check: check } = details
  const lists = useApi<Bank['Watchlist'][]>('/staff/watchlists')
  const [rejecting, setRejecting] = useState(false)
  const type = customer.type === 'corporate' ? 'kyb' : 'kyc'
  const decide = useAction((result: 'approved' | 'rejected') => api(`/staff/registration-applications/${application.application_id}/compliance-check`, { method: 'POST', body: { type, result } }), {
    success: (_, result) => (result === 'approved' ? 'The customer is approved.' : 'The application is rejected.'),
    onDone: () => setRejecting(false),
  })

  if (check) {
    return (
      <Card title="Decision" icon={IconCheck}>
        <Facts rows={[['Result', <Status key="result" value={check.result} />], ['Check', check.type.toUpperCase()], ['Employee', `No. ${check.employee_id}`], ['Date', formatDateTime(check.checked_at)]]} />
      </Card>
    )
  }

  const results = lists.data?.map((list) => lastScreening(screenings, list.list_id)?.result)
  const steps: [string, boolean][] = [
    ['Data check passed', verifications.at(-1)?.result === 'passed'],
    ['All lists screened, no match', Boolean(results?.length && results.every((result) => result === 'clear'))],
    ['Risk rating set', customer.risk_rating !== null],
  ]
  return (
    <>
      <Card title="Decision" icon={IconCheck}>
        <p className="text-muted">Approval makes the customer active. The customer can then open an account.</p>
        <Button full disabled={steps.some(([, done]) => !done)} busy={decide.isPending && decide.variables === 'approved'} onClick={() => decide.mutate('approved')}><IconCheck />Approve</Button>
        <Button full variant="outline" disabled={decide.isPending} onClick={() => setRejecting(true)}><IconX />Reject</Button>
      </Card>
      <Card title="Before approval" icon={IconCheck}>
        <ul className="divide-y">
          {steps.map(([name, done]) => (
            <li key={name} className={cn('flex items-center gap-3 py-3 font-medium', !done && 'text-muted')}>
              {done ? <IconCheck className="size-[19px] text-green" aria-label="Done" /> : <IconClockHour4 className="size-[19px]" aria-label="Not done" />}
              {name}
            </li>
          ))}
        </ul>
      </Card>
      {customer.risk_rating === 'high' && <Note kind="warning" title="High risk needs the manager">Only the Compliance Manager can approve a customer with a high risk rating.</Note>}
      <Confirm open={rejecting} onClose={() => setRejecting(false)} title="Reject this application?" text="The customer can correct the data and send a new application." action="Reject" busy={decide.isPending} onConfirm={() => decide.mutate('rejected')} />
    </>
  )
}
