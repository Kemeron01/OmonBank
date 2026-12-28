// format number
const number = (digits: number) => new Intl.NumberFormat('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const whole = number(0)
const cents = number(2)

// format amount
export function formatAmount(minor: number, currency: string) {
  return currency === 'UZS' && minor % 100 === 0 ? whole.format(minor / 100) : cents.format(minor / 100)
}

// format money
export function formatMoney(minor: number, currency: string) {
  return `${formatAmount(minor, currency)} ${currency}`
}

// parse money
export function parseMoney(text: string): number | null {
  const clean = text.replace(/[\s,]/g, '')
  if (!/^\d{1,13}(\.\d{1,2})?$/.test(clean)) return null
  const [units, fraction = ''] = clean.split('.')
  return Number(units) * 100 + Number(fraction.padEnd(2, '0'))
}

// format rate
export function formatRate(rate: string) {
  const value = Number(rate)
  return new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: value >= 1000 ? 2 : 4 }).format(value)
}

// format percent
export function formatPercent(value: string) {
  return `${Number(value)}%`
}

// parse date
function toDate(value: string) {
  return value.length === 10 ? new Date(`${value}T00:00:00`) : new Date(value)
}

// date parts
const parts = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', options)
const day = parts({ day: '2-digit', month: 'short', year: 'numeric' })
const time = parts({ hour: '2-digit', minute: '2-digit' })

// format date
export function formatDate(value: string) {
  return day.format(toDate(value))
}

// format time
export function formatDateTime(value: string) {
  return `${formatDate(value)}, ${time.format(toDate(value))}`
}

// current date
export function today() {
  return new Date().toLocaleDateString('sv')
}

// split digits
const inFours = (text: string) => text.replace(/(.{4})(?=.)/g, '$1 ')

// format account
export function formatAccount(no: string) {
  return inFours(no.replace(/[^\p{L}\d]/gu, '').toUpperCase())
}

// format phone
export function formatPhone(phone: string) {
  const digits = phone.replace(/\D/g, '').slice(0, 15)
  const inGroups = (text: string, sizes: number[]) => {
    let start = 0
    return [...sizes.map((size) => text.slice(start, (start += size))), text.slice(start)].filter(Boolean).join(' ')
  }
  if (digits.startsWith('998')) return `+${inGroups(digits, [3, 2, 3, 2, 2])}`
  if (phone.trimStart().startsWith('+')) return `+${inGroups(digits, [3, 3, 3, 3])}`
  return inGroups(digits, [2, 3, 2, 2])
}

// clean phone
export function plainPhone(phone: string) {
  const digits = phone.replace(/\D/g, '')
  if (!digits) return ''
  return `+${digits.length === 9 && !phone.includes('+') ? '998' : ''}${digits}`
}

// format document
export function formatDocument(no: string) {
  return no.toUpperCase().replace(/[^A-Z0-9-]/g, '').replace(/^([A-Z]+)(?=\d)/, '$1 ')
}

// format registration
export function formatRegistration(no: string) {
  const text = no.replace(/\s/g, '')
  return /^\d+$/.test(text) ? text.replace(/(.{3})(?=.)/g, '$1 ') : no
}

// mask amount
export function maskAmount(text: string) {
  const [units, ...rest] = text.replace(/[^\d.]/g, '').split('.')
  return units.replace(/\B(?=(\d{3})+$)/g, ',') + (rest.length ? `.${rest.join('')}` : '')
}

// short account
export function shortAccount(no: string) {
  return `•• ${no.slice(-4)}`
}

// status label
export function label(code: string) {
  const text = code.replaceAll('_', ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

// name initials
export function initials(name: string) {
  const words = name.split(/\s+/).filter((word) => /^\p{L}/u.test(word))
  const letters = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '?').slice(0, 2)
  return letters.toUpperCase()
}
