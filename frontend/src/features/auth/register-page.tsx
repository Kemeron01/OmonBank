import { IconArrowRight, IconBuildingSkyscraper, IconDeviceMobile, IconFileDescription, IconLock, IconMail, IconMapPin, IconUser, IconUserPlus, IconX } from '@tabler/icons-react'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { DateField } from '@/components/ui/date-field'
import { Button } from '@/components/ui/button'
import { Field, Pair } from '@/components/ui/field'
import { Note } from '@/components/ui/note'
import { AuthLayout } from '@/features/auth/auth-layout'
import { api, ApiError } from '@/lib/api'
import { sessionKey, type Session } from '@/lib/auth'
import { cn } from '@/lib/cn'
import { formatPhone, formatRegistration, plainPhone, today } from '@/lib/format'
import type { Bank } from '@/types/bank'

const empty = { first_name: '', last_name: '', birth_date: '', company_name: '', registration_no: '', street: '', city: '', zip: '', phone: '', email: '', password: '' }

// register page
export function RegisterPage() {
  const client = useQueryClient()
  const [type, setType] = useState<Bank['CustomerType']>('individual')
  const [form, setForm] = useState(empty)
  const [owners, setOwners] = useState([''])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)

  const fields = error?.fields ?? {}
  const bind = (name: keyof typeof empty, errorName: string = name) => ({
    value: form[name],
    onChange: (value: string) => setForm((old) => ({ ...old, [name]: value })),
    error: fields[errorName],
    required: true,
  })

  async function register() {
    setBusy(true)
    setError(null)
    const { first_name, last_name, birth_date, company_name, registration_no, street, city, zip, phone, email, password } = form
    const body: Bank['RegisterRequest'] = {
      type,
      email: email.trim(),
      password,
      phones: [plainPhone(phone)],
      address: { street, city, zip },
      ...(type === 'individual' ? { first_name, last_name, birth_date } : { company_name, registration_no: registration_no.replace(/^[\d\s]+$/, (digits) => digits.replace(/\s/g, '')), owners: owners.filter((owner) => owner.trim()) }),
    }
    try {
      client.setQueryData(sessionKey, await api<Session>('/auth/register', { method: 'POST', body }))
    } catch (reason) {
      setError(reason as ApiError)
      setBusy(false)
    }
  }

  return (
    <AuthLayout kind="register" title="Create an account" wide>
      <div role="group" aria-label="Type of customer" className="grid grid-cols-2 gap-1 rounded-xl bg-canvas p-1">
        {(['individual', 'corporate'] as const).map((value) => (
          <button key={value} type="button" aria-pressed={type === value} onClick={() => { setType(value); setError(null) }} className={cn('h-[42px] rounded-[10px] text-[14px] transition-colors', type === value ? 'bg-white font-semibold text-blue shadow-card' : 'font-medium text-muted hover:text-ink')}>
            {value === 'individual' ? 'Individual' : 'Company'}
          </button>
        ))}
      </div>
      {error && <Note kind="error" title={error.message} />}
      <form className="flex flex-col gap-5" onSubmit={(event) => { event.preventDefault(); void register() }}>
        {type === 'individual' ? (
          <>
            <Pair>
              <Field label="First name" autoComplete="given-name" icon={IconUser} {...bind('first_name')} />
              <Field label="Last name" autoComplete="family-name" icon={IconUser} {...bind('last_name')} />
            </Pair>
            <DateField label="Birth date" max={today()} {...bind('birth_date')} />
          </>
        ) : (
          <>
            <Pair>
              <Field label="Company name" autoComplete="organization" icon={IconBuildingSkyscraper} {...bind('company_name')} />
              <Field label="Registration number" placeholder="305 418 227" mask={formatRegistration} icon={IconFileDescription} {...bind('registration_no')} />
            </Pair>
            <Pair>
              {owners.map((owner, index) => (
                <div key={index} className="flex min-w-0 items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <Field label={owners.length > 1 ? `Owner ${index + 1}` : 'Owner'} required icon={IconUser} value={owner} error={index === 0 ? fields.owners : undefined} onChange={(value) => setOwners(owners.map((old, place) => (place === index ? value : old)))} />
                  </div>
                  {owners.length > 1 && (
                    <button type="button" aria-label={`Remove owner ${index + 1}`} onClick={() => setOwners(owners.filter((_, place) => place !== index))} className="grid h-[54px] w-10 place-items-center rounded-xl text-muted hover:bg-canvas hover:text-ink">
                      <IconX className="size-5" />
                    </button>
                  )}
                </div>
              ))}
            </Pair>
            {owners.length < 20 && <Button variant="soft" size="sm" className="self-start" onClick={() => setOwners([...owners, ''])}><IconUserPlus />Add another owner</Button>}
          </>
        )}
        <Pair>
          <Field label="Street" autoComplete="address-line1" icon={IconMapPin} {...bind('street', 'address.street')} />
          <Field label="City" autoComplete="address-level2" icon={IconBuildingSkyscraper} {...bind('city', 'address.city')} />
          <Field label="ZIP code" autoComplete="postal-code" icon={IconMapPin} {...bind('zip', 'address.zip')} />
          <Field label="Phone" type="tel" autoComplete="tel" placeholder="+998 90 123 45 67" mask={formatPhone} icon={IconDeviceMobile} {...bind('phone', 'phones')} />
          <Field label="Email" type="email" autoComplete="username" icon={IconMail} {...bind('email')} />
          <Field label="Password" type="password" autoComplete="new-password" minLength={10} hint="At least 10 characters." icon={IconLock} {...bind('password')} />
        </Pair>
        <Button type="submit" full busy={busy}><IconArrowRight />{busy ? 'Creating…' : 'Create account'}</Button>
      </form>
      <p className="border-t pt-5 text-center text-[14px] text-muted">
        Already have an account? <Link to="/login" className="font-semibold text-blue hover:text-blue-dark">Sign in</Link>
      </p>
    </AuthLayout>
  )
}
