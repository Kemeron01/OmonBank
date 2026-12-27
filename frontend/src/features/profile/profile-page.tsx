import { IconArrowRight, IconEdit, IconFileDescription, IconFilePlus, IconPlus, IconSend, IconUser, IconUsersGroup } from '@tabler/icons-react'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { DateField } from '@/components/ui/date-field'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Card, Columns, Facts, Item, List } from '@/components/ui/card'
import { Field, Pair, SelectField } from '@/components/ui/field'
import { Note } from '@/components/ui/note'
import { Loaded } from '@/components/ui/state'
import { Status } from '@/components/ui/status'
import { Steps } from '@/components/ui/steps'
import { Avatar, Tile } from '@/components/ui/tile'
import { documentNames, firstSteps, nameOf } from '@/features/profile/customer'
import { api } from '@/lib/api'
import { useAction, useApi } from '@/lib/data'
import { formatDate, formatDateTime, formatDocument, formatPhone, formatRegistration, label, today } from '@/lib/format'
import type { Bank } from '@/types/bank'

export function ProfilePage() {
  const profile = useApi<Bank['Customer']>('/me/profile')
  return <Page title="Profile"><Loaded query={profile}>{(customer) => <Profile customer={customer} />}</Loaded></Page>
}

function Profile({ customer }: { customer: Bank['Customer'] }) {
  const documents = useApi<Bank['IdentityDocument'][]>('/me/documents')
  const applications = useApi<Bank['RegistrationApplication'][]>('/me/registration-applications', { refresh: (list) => (list?.[0]?.status === 'submitted' ? 15_000 : false) })
  const last = applications.data?.[0]
  const waiting = last?.status === 'submitted'
  // The decision came while the page was open: load the customer and the menu again.
  const client = useQueryClient()
  const wasWaiting = useRef(false)
  useEffect(() => {
    if (wasWaiting.current && !waiting) void client.invalidateQueries()
    wasWaiting.current = waiting
  }, [waiting, client])

  const canApply = customer.status === 'pending' || customer.status === 'rejected'
  const hasValid = documents.data?.some((document) => document.expiry_date > today()) ?? false

  const apply = useAction(() => api('/me/registration-applications', { method: 'POST' }), { success: 'Your data is sent to the bank.' })

  return (
    <>
      {customer.status !== 'active' && customer.status !== 'blocked' && <Steps names={firstSteps} current={waiting ? 1 : 0} />}
      <Columns
        side={
          <>
            {waiting && (
              <Card title="What happens next" icon={IconArrowRight}>
                <p className="text-muted">Onboarding checks your data, then Compliance makes the decision. This page updates by itself. Nothing else is needed from you now.</p>
              </Card>
            )}
            {canApply && !waiting && applications.data && (
              <Card title="Next step" icon={IconArrowRight}>
                <p className="text-muted">Add at least one valid document, then send your data to the bank for checking.</p>
                <Button full disabled={!hasValid} busy={apply.isPending} onClick={() => apply.mutate()}><IconSend />{last ? 'Send a new application' : 'Send for checking'}</Button>
              </Card>
            )}
            <Card title="Contacts" icon={IconUser}>
              <Facts rows={[['Email', customer.email], ['Phone', customer.phones.map(formatPhone).join(', ')], ['Address', `${customer.address.street}, ${customer.address.city}, ${customer.address.zip}`]]} />
              <Button asChild variant="outline" className="self-start"><Link to="/profile/contacts"><IconEdit />Change contacts</Link></Button>
            </Card>
          </>
        }
      >
        <Card className="gap-0 py-3! sm:py-3!">
          <Item
            lead={<Avatar name={nameOf(customer)} large />}
            title={nameOf(customer)}
            text={customer.type === 'individual' ? `Individual • Born ${formatDate(customer.birth_date!)}` : `Company • Registration number ${formatRegistration(customer.registration_no!)}`}
          >
            {waiting ? <Status value="submitted" text="In review" /> : <Status value={customer.status} text={customer.status === 'pending' ? 'Not verified' : undefined} />}
          </Item>
        </Card>

        {last?.status === 'rejected' && !waiting && customer.status === 'rejected' && (
          <Note kind="error" title="The application was rejected">Check your details, add a valid document and send a new application.</Note>
        )}

        {customer.owners && customer.owners.length > 0 && (
          <Card title="Owners" icon={IconUsersGroup}>
            <List>{customer.owners.map((owner) => <Item key={owner} lead={<Avatar name={owner} />} title={owner} text="Owner" />)}</List>
          </Card>
        )}

        {canApply && !waiting && <AddDocument type={customer.type} />}

        <Card title="My documents" icon={IconFileDescription}>
          <Loaded query={documents} lines={1}>
            {(list) =>
              list.length === 0 ? (
                <p className="text-muted">No documents yet.</p>
              ) : (
                <List>
                  {list.map((document) => {
                    const valid = document.expiry_date > today()
                    return (
                      <Item key={document.document_no} lead={<Tile icon={IconFileDescription} tone={valid ? 'gray' : 'red'} />} title={documentNames[document.type]} text={`${formatDocument(document.document_no)} • ${valid ? 'Valid until' : 'Expired'} ${formatDate(document.expiry_date)}`}>
                        {!valid && <Status value="expired" />}
                      </Item>
                    )
                  })}
                </List>
              )
            }
          </Loaded>
        </Card>

        {last && (
          <Card title="Registration application" icon={IconFileDescription}>
            <Facts rows={[['Application', `No. ${last.application_id}`], ['Sent', formatDateTime(last.submitted_at)], ['Channel', label(last.channel)], ['Status', <Status key="status" value={last.status} />]]} />
          </Card>
        )}
      </Columns>
    </>
  )
}

function AddDocument({ type }: { type: Bank['CustomerType'] }) {
  const kinds: Bank['IdentityDocument']['type'][] = type === 'individual' ? ['passport', 'id_card'] : ['company_certificate']
  const [kind, setKind] = useState(kinds[0])
  const [number, setNumber] = useState('')
  const [expiry, setExpiry] = useState('')

  const add = useAction(
    () => api<Bank['IdentityDocument']>('/me/documents', { method: 'POST', body: { type: kind, document_no: number.replace(/\s/g, '').toUpperCase(), expiry_date: expiry } }),
    {
      success: 'The document is added.',
      onDone: () => {
        setNumber('')
        setExpiry('')
      },
    },
  )

  return (
    <Card title={type === 'individual' ? 'Add an identity document' : 'Add a company document'} icon={IconPlus}>
      <p className="text-muted">Copy the data from your document.</p>
      <form className="flex flex-col gap-5" onSubmit={(event) => { event.preventDefault(); add.mutate() }}>
        <Pair>
          <SelectField label="Document type" value={kind} onChange={(value) => setKind(value as typeof kind)} choices={kinds.map((value) => ({ value, title: documentNames[value] }))} error={add.fields.type} />
          <Field label="Document number" required placeholder="AB 1234567" minLength={4} mask={formatDocument} value={number} onChange={setNumber} error={add.fields.document_no} />
        </Pair>
        <DateField label="Expiry date" required min={today()} value={expiry} onChange={setExpiry} error={add.fields.expiry_date} />
        <Button type="submit" variant="soft" className="self-start" busy={add.isPending}><IconFilePlus />Add document</Button>
      </form>
    </Card>
  )
}
