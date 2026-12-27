import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { useAuth } from '@/lib/useAuth'
import { parseApiError } from '@/lib/format'

export function LoginPage() {
  const { login, register } = useAuth()
  const navigate = useNavigate()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [custType, setCustType] = useState<'individual' | 'corporate'>('individual')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Login fields
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  // Register fields
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [birthDate, setBirthDate] = useState('2000-01-15')
  const [companyName, setCompanyName] = useState('')
  const [registrationNo, setRegistrationNo] = useState('')
  const [phone, setPhone] = useState('+998901234567')
  const [street, setStreet] = useState('Amir Temur 15')
  const [city, setCity] = useState('Tashkent')
  const [zip, setZip] = useState('100000')

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      if (mode === 'login') {
        const s = await login(email, password)
        navigate(s.kind === 'employee' ? '/staff' : '/')
      } else {
        const base: Record<string, unknown> = {
          type: custType,
          email,
          password,
          phones: [phone.trim()],
          address: { street: street.trim(), city: city.trim(), zip: zip.trim() },
        }
        if (custType === 'individual') {
          base.first_name = firstName.trim()
          base.last_name = lastName.trim()
          base.birth_date = birthDate
        } else {
          base.company_name = companyName.trim()
          base.registration_no = registrationNo.trim()
          base.owners = []
        }
        await register(base)
        navigate('/profile')
      }
    } catch (err) {
      setError(parseApiError(err))
    } finally {
      setSubmitting(false)
    }
  }

  function fillAdminDemo() {
    setMode('login')
    setEmail('admin@omonbank.example')
    setPassword('change-me-12345')
    setError('')
  }

  return (
    <div className="auth-page">
      <section className="auth-hero">
        <div>
          <div className="brand" style={{ padding: 0 }}>
            <span className="brand-mark">O</span>
            <span>OmonBank</span>
          </div>
          <h1>Modern, Modular Digital Banking</h1>
          <p>
            Manage multi-currency accounts, instant transfers, virtual and physical cards, loans, KYC onboarding, and live FX rates from one secure platform.
          </p>
          <div className="auth-features">
            <div className="auth-feature"><strong>Core Banking & Ledger</strong> — Double-entry bookkeeping with current, hold, and available balances.</div>
            <div className="auth-feature"><strong>Real-Time Monitoring</strong> — Velocity limits, fraud alerts, and idempotent payment protection.</div>
            <div className="auth-feature"><strong>Full Lifecycle</strong> — Onboarding, Compliance (KYC/KYB), Cards, Loans, Payments & Treasury.</div>
          </div>
        </div>
        <div style={{ color: '#94a3b8', fontSize: '0.84rem' }}>
          Omon Bank · Connected live to Go backend (:8080)
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <div className="tabs" role="tablist">
            <button type="button" className={`tab${mode === 'login' ? ' active' : ''}`} onClick={() => { setMode('login'); setError('') }}>
              Sign in
            </button>
            <button type="button" className={`tab${mode === 'register' ? ' active' : ''}`} onClick={() => { setMode('register'); setError('') }}>
              Create account
            </button>
          </div>

          {error && <div className="alert alert-error" style={{ marginBottom: 14 }}>{error}</div>}

          <form className="form-grid" onSubmit={handleSubmit}>
            {mode === 'register' && (
              <>
                <div className="field">
                  <label htmlFor="custType">Customer Type</label>
                  <select id="custType" value={custType} onChange={(e) => setCustType(e.target.value as 'individual' | 'corporate')}>
                    <option value="individual">Individual</option>
                    <option value="corporate">Corporate</option>
                  </select>
                </div>

                {custType === 'individual' ? (
                  <>
                    <div className="form-row">
                      <div className="field">
                        <label htmlFor="firstName">First name</label>
                        <input id="firstName" required value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="Aziz" />
                      </div>
                      <div className="field">
                        <label htmlFor="lastName">Last name</label>
                        <input id="lastName" required value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="Karimov" />
                      </div>
                    </div>
                    <div className="field">
                      <label htmlFor="birthDate">Birth date</label>
                      <input id="birthDate" type="date" required value={birthDate} onChange={(e) => setBirthDate(e.target.value)} />
                    </div>
                  </>
                ) : (
                  <div className="form-row">
                    <div className="field">
                      <label htmlFor="companyName">Company name</label>
                      <input id="companyName" required value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Omon Tech LLC" />
                    </div>
                    <div className="field">
                      <label htmlFor="regNo">Registration No.</label>
                      <input id="regNo" required value={registrationNo} onChange={(e) => setRegistrationNo(e.target.value)} placeholder="REG-9001" />
                    </div>
                  </div>
                )}
              </>
            )}

            <div className="field">
              <label htmlFor="email">Email</label>
              <input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            </div>

            <div className="field">
              <label htmlFor="password">Password {mode === 'register' && <span className="text-muted">(min 10 chars)</span>}</label>
              <input id="password" type="password" required minLength={mode === 'register' ? 10 : 1} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••••" />
            </div>

            {mode === 'register' && (
              <>
                <div className="field">
                  <label htmlFor="phone">Phone</label>
                  <input id="phone" required value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="street">Street address</label>
                  <input id="street" required value={street} onChange={(e) => setStreet(e.target.value)} />
                </div>
                <div className="form-row">
                  <div className="field">
                    <label htmlFor="city">City</label>
                    <input id="city" required value={city} onChange={(e) => setCity(e.target.value)} />
                  </div>
                  <div className="field">
                    <label htmlFor="zip">ZIP</label>
                    <input id="zip" required value={zip} onChange={(e) => setZip(e.target.value)} />
                  </div>
                </div>
              </>
            )}

            <button type="submit" className="btn btn-primary" disabled={submitting} style={{ marginTop: 4 }}>
              {submitting ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Register & Sign in'}
            </button>
          </form>

          {mode === 'login' && (
            <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--border)', fontSize: '0.84rem' }}>
              <div className="text-muted" style={{ marginBottom: 8 }}>
                Demo staff admin account to approve onboarding, cards & loans:
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={fillAdminDemo} style={{ width: '100%' }}>
                Fill Admin Demo Credentials
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
