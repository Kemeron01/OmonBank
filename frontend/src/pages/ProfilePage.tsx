import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { apiFetch } from '@/lib/api'
import { formatDate, formatDateTime, parseApiError } from '@/lib/format'
import { useAuth } from '@/lib/useAuth'
import type { Customer, IdentityDocument, RegistrationApplication } from '@/types/bank'

export function ProfilePage() {
  const qc = useQueryClient()
  const { refresh } = useAuth()
  const profileQ = useQuery({ queryKey: ['me-profile'], queryFn: () => apiFetch<Customer>('/me/profile') })
  const docsQ = useQuery({ queryKey: ['me-documents'], queryFn: () => apiFetch<IdentityDocument[]>('/me/documents') })
  const appsQ = useQuery({ queryKey: ['me-reg-apps'], queryFn: () => apiFetch<RegistrationApplication[]>('/me/registration-applications') })

  const [emailEdit, setEmailEdit] = useState<string | null>(null)
  const [phoneEdit, setPhoneEdit] = useState<string | null>(null)
  const [streetEdit, setStreetEdit] = useState<string | null>(null)
  const [cityEdit, setCityEdit] = useState<string | null>(null)
  const [zipEdit, setZipEdit] = useState<string | null>(null)

  const [docNo, setDocNo] = useState('')
  const [docType, setDocType] = useState<IdentityDocument['type']>('passport')
  const [expiryDate, setExpiryDate] = useState('2032-12-31')

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const profile = profileQ.data
  const email = emailEdit ?? profile?.email ?? ''
  const phone = phoneEdit ?? profile?.phones[0] ?? ''
  const street = streetEdit ?? profile?.address.street ?? ''
  const city = cityEdit ?? profile?.address.city ?? ''
  const zip = zipEdit ?? profile?.address.zip ?? ''

  const saveProfileMut = useMutation({
    mutationFn: () =>
      apiFetch<Customer>('/me/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          email: email.trim(),
          phones: [phone.trim()],
          address: { street: street.trim(), city: city.trim(), zip: zip.trim() },
        }),
      }),
    onSuccess: () => {
      setError('')
      setSuccess('Profile contact details updated.')
      setEmailEdit(null)
      setPhoneEdit(null)
      setStreetEdit(null)
      setCityEdit(null)
      setZipEdit(null)
      void qc.invalidateQueries({ queryKey: ['me-profile'] })
      void refresh()
    },
    onError: (err) => setError(parseApiError(err)),
  })

  const addDocMut = useMutation({
    mutationFn: () =>
      apiFetch<IdentityDocument>('/me/documents', {
        method: 'POST',
        body: JSON.stringify({
          document_no: docNo.trim(),
          type: docType,
          expiry_date: expiryDate,
        }),
      }),
    onSuccess: (d) => {
      setError('')
      setSuccess(`Identity document ${d.document_no} added.`)
      setDocNo('')
      void qc.invalidateQueries({ queryKey: ['me-documents'] })
    },
    onError: (err) => setError(parseApiError(err)),
  })

  const submitAppMut = useMutation({
    mutationFn: () =>
      apiFetch<RegistrationApplication>('/me/registration-applications', { method: 'POST' }),
    onSuccess: (a) => {
      setError('')
      setSuccess(`Registration application #${a.application_id} submitted for compliance review.`)
      void qc.invalidateQueries({ queryKey: ['me-reg-apps'] })
    },
    onError: (err) => setError(parseApiError(err)),
  })

  function handleSaveProfile(e: FormEvent) {
    e.preventDefault()
    saveProfileMut.mutate()
  }

  function handleAddDoc(e: FormEvent) {
    e.preventDefault()
    addDocMut.mutate()
  }

  const docs = docsQ.data ?? []
  const apps = appsQ.data ?? []

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>Profile & KYC Onboarding</h1>
          <p>Update contact details, add identity documents, and submit your onboarding application.</p>
        </div>
        {profile && <StatusBadge status={profile.status} />}
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="step-rail" aria-label="Onboarding progress">
        <div className="step-item done">
          <span className="step-num">1</span>
          <span>Profile created</span>
        </div>
        <div className={`step-item${docs.length > 0 ? ' done' : ''}`}>
          <span className="step-num">2</span>
          <span>Add identity document</span>
        </div>
        <div className={`step-item${apps.length > 0 ? ' done' : ''}`}>
          <span className="step-num">3</span>
          <span>Submit for review</span>
        </div>
        <div className={`step-item${profile?.status === 'active' ? ' done' : ''}`}>
          <span className="step-num">4</span>
          <span>Compliance approved</span>
        </div>
      </div>

      <div className="grid grid-2">
        <section className="card">
          <div className="card-title">Contact Details</div>
          <form className="form-grid" onSubmit={handleSaveProfile}>
            <div className="field">
              <label htmlFor="pEmail">Email</label>
              <input id="pEmail" type="email" required value={email} onChange={(e) => setEmailEdit(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="pPhone">Phone</label>
              <input id="pPhone" required value={phone} onChange={(e) => setPhoneEdit(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="pStreet">Street</label>
              <input id="pStreet" required value={street} onChange={(e) => setStreetEdit(e.target.value)} />
            </div>
            <div className="form-row">
              <div className="field">
                <label htmlFor="pCity">City</label>
                <input id="pCity" required value={city} onChange={(e) => setCityEdit(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="pZip">ZIP</label>
                <input id="pZip" required value={zip} onChange={(e) => setZipEdit(e.target.value)} />
              </div>
            </div>
            <button type="submit" className="btn btn-primary" disabled={saveProfileMut.isPending}>
              {saveProfileMut.isPending ? 'Saving...' : 'Save Contact Details'}
            </button>
          </form>
        </section>

        <section className="card">
          <div className="card-title">Add Identity Document</div>
          <form className="form-grid" onSubmit={handleAddDoc}>
            <div className="field">
              <label htmlFor="docType">Document Type</label>
              <select id="docType" value={docType} onChange={(e) => setDocType(e.target.value as IdentityDocument['type'])}>
                <option value="passport">Passport</option>
                <option value="id_card">ID Card</option>
                <option value="company_certificate">Company Certificate</option>
              </select>
            </div>
            <div className="form-row">
              <div className="field">
                <label htmlFor="docNo">Document Number</label>
                <input id="docNo" required value={docNo} onChange={(e) => setDocNo(e.target.value)} placeholder="AA1234567" />
              </div>
              <div className="field">
                <label htmlFor="docExp">Expiry Date</label>
                <input id="docExp" type="date" required value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
              </div>
            </div>
            <button type="submit" className="btn btn-primary" disabled={addDocMut.isPending}>
              {addDocMut.isPending ? 'Adding...' : 'Add Document'}
            </button>
          </form>

          {docs.length > 0 && (
            <div className="table-wrap" style={{ marginTop: 14 }}>
              <table className="table">
                <thead><tr><th>Type</th><th>Number</th><th>Expiry</th></tr></thead>
                <tbody>
                  {docs.map((d) => (
                    <tr key={d.document_no}>
                      <td style={{ textTransform: 'capitalize' }}>{d.type.replaceAll('_', ' ')}</td>
                      <td className="mono">{d.document_no}</td>
                      <td>{formatDate(d.expiry_date)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <section className="card">
        <div className="card-title">
          <span>Registration Applications</span>
          <button
            type="button"
            className="btn btn-success btn-sm"
            disabled={submitAppMut.isPending}
            onClick={() => submitAppMut.mutate()}
          >
            {submitAppMut.isPending ? 'Submitting...' : 'Submit for Compliance Review'}
          </button>
        </div>
        {apps.length === 0 ? (
          <div className="empty-state">
            Add at least one identity document above, then click <strong>Submit for Compliance Review</strong>.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Application ID</th><th>Channel</th><th>Submitted</th><th>Status</th></tr></thead>
              <tbody>
                {apps.map((a) => (
                  <tr key={a.application_id}>
                    <td className="mono">{a.application_id}</td>
                    <td style={{ textTransform: 'capitalize' }}>{a.channel}</td>
                    <td>{formatDateTime(a.submitted_at)}</td>
                    <td><StatusBadge status={a.status} /></td>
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
