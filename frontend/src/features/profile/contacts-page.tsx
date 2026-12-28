import { IconBuildingSkyscraper, IconCheck, IconDeviceMobile, IconEdit, IconMail, IconMapPin, IconPlus, IconX } from '@tabler/icons-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { plainPhone, formatPhone } from '@/lib/format'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Card, Columns } from '@/components/ui/card'
import { Actions, Field, Pair } from '@/components/ui/field'
import { Note } from '@/components/ui/note'
import { Loaded } from '@/components/ui/state'
import { api } from '@/lib/api'
import { useAction, useApi } from '@/lib/data'
import type { Bank } from '@/types/bank'

// contacts page
export function ContactsPage() {
  const profile = useApi<Bank['Customer']>('/me/profile')
  return <Page title="Profile" back="/profile"><Loaded query={profile}>{(customer) => <ContactsForm customer={customer} />}</Loaded></Page>
}

// contacts form
function ContactsForm({ customer }: { customer: Bank['Customer'] }) {
  const navigate = useNavigate()
  const [email, setEmail] = useState(customer.email)
  const [phones, setPhones] = useState(customer.phones.map(formatPhone))
  const [address, setAddress] = useState(customer.address)

  const save = useAction(
    () => api('/me/profile', { method: 'PATCH', body: { email: email.trim(), phones: phones.map(plainPhone).filter(Boolean), address } }),
    { success: 'Your contacts are saved.', onDone: () => void navigate('/profile') },
  )

  return (
    <Columns
      side={
        <>
          <Note title="The email is also your login">Use the new email the next time you sign in.</Note>
          <Note kind="warning" title={customer.type === 'individual' ? 'Names and birth date do not change here' : 'Company data does not change here'}>The bank checked them during registration.</Note>
        </>
      }
    >
      <Card title="Change contacts" icon={IconEdit}>
        <form className="flex flex-col gap-5" onSubmit={(event) => { event.preventDefault(); save.mutate() }}>
          <Field label="Email" type="email" required autoComplete="email" icon={IconMail} value={email} onChange={setEmail} error={save.fields.email} />
          <Pair>
            {phones.map((phone, index) => (
              <Field key={index} label={index === 0 ? 'Phone' : `Phone ${index + 1}`} type="tel" mask={formatPhone} required={index === 0} icon={IconDeviceMobile} value={phone} error={index === 0 ? save.fields.phones : undefined} onChange={(value) => setPhones(phones.map((old, place) => (place === index ? value : old)))} />
            ))}
          </Pair>
          {phones.length < 5 && <Button variant="soft" size="sm" className="self-start" onClick={() => setPhones([...phones, ''])}><IconPlus />Add a phone</Button>}
          <Field label="Street" required icon={IconMapPin} value={address.street} onChange={(street) => setAddress({ ...address, street })} error={save.fields['address.street']} />
          <Pair>
            <Field label="City" required icon={IconBuildingSkyscraper} value={address.city} onChange={(city) => setAddress({ ...address, city })} error={save.fields['address.city']} />
            <Field label="ZIP code" required icon={IconMapPin} value={address.zip} onChange={(zip) => setAddress({ ...address, zip })} error={save.fields['address.zip']} />
          </Pair>
          <Actions>
            <Button variant="outline" onClick={() => void navigate('/profile')}><IconX />Cancel</Button>
            <Button type="submit" busy={save.isPending}><IconCheck />Save</Button>
          </Actions>
        </form>
      </Card>
    </Columns>
  )
}
