const number = (digits: number) => new Intl.NumberFormat('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const whole = number(0)
const cents = number(2)

/** 1025 -> "10.25". Round sums in UZS have no fraction, as in the design. */
export function formatAmount(minor: number, currency: string) {
  return currency === 'UZS' && minor % 100 === 0 ? whole.format(minor / 100) : cents.format(minor / 100)
}

export function formatMoney(minor: number, currency: string) {
  return `${formatAmount(minor, currency)} ${currency}`
}

/** "1,250.5" -> 125050. Returns null if the text is not a sum. */
export function parseMoney(text: string): number | null {
  const clean = text.replace(/[\s,]/g, '')
  if (!/^\d{1,13}(\.\d{1,2})?$/.test(clean)) return null
  const [units, fraction = ''] = clean.split('.')
  return Number(units) * 100 + Number(fraction.padEnd(2, '0'))
}

/** "12050.0000" -> "12,050.00", small rates keep four digits: "163.4055" */
export function formatRate(rate: string) {
  const value = Number(rate)
  return new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: value >= 1000 ? 2 : 4 }).format(value)
}

/** "24.0000" -> "24%" */
export function formatPercent(value: string) {
  return `${Number(value)}%`
}

// "2026-12-26" is a calendar day, so it must not move with the time zone.
function toDate(value: string) {
  return value.length === 10 ? new Date(`${value}T00:00:00`) : new Date(value)
}

const parts = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', options)
const day = parts({ day: '2-digit', month: 'short', year: 'numeric' })
const time = parts({ hour: '2-digit', minute: '2-digit' })

export function formatDate(value: string) {
  return day.format(toDate(value))
}

export function formatDateTime(value: string) {
  return `${formatDate(value)}, ${time.format(toDate(value))}`
}

/** Today in the time zone of the user, as "2026-12-26". */
export function today() {
  return new Date().toLocaleDateString('sv')
}

const inFours = (text: string) => text.replace(/(.{4})(?=.)/g, '$1 ')

/** "20208000100000014821" -> "2020 8000 1000 0001 4821" */
export function formatAccount(no: string) {
  return inFours(no.replace(/[^\p{L}\d]/gu, '').toUpperCase())
}

/** "+998901234567" -> "+998 90 123 45 67", numbers of other countries go in groups of three. */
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

/** "+998 90 123 45 67" -> "+998901234567". Nine digits without a code are a number in Uzbekistan. */
export function plainPhone(phone: string) {
  const digits = phone.replace(/\D/g, '')
  if (!digits) return ''
  return `+${digits.length === 9 && !phone.includes('+') ? '998' : ''}${digits}`
}

/** "AB1234567" -> "AB 1234567" */
export function formatDocument(no: string) {
  return no.toUpperCase().replace(/[^A-Z0-9-]/g, '').replace(/^([A-Z]+)(?=\d)/, '$1 ')
}

/** "305418227" -> "305 418 227" */
export function formatRegistration(no: string) {
  const text = no.replace(/\s/g, '')
  return /^\d+$/.test(text) ? text.replace(/(.{3})(?=.)/g, '$1 ') : no
}

/** Adds commas while a sum is typed: "1250000.5" -> "1,250,000.5" */
export function maskAmount(text: string) {
  const [units, ...rest] = text.replace(/[^\d.]/g, '').split('.')
  return units.replace(/\B(?=(\d{3})+$)/g, ',') + (rest.length ? `.${rest.join('')}` : '')
}

/** "20208000100000014821" -> "•• 4821" */
export function shortAccount(no: string) {
  return `•• ${no.slice(-4)}`
}

/** "core_banking" -> "Core banking" */
export function label(code: string) {
  const text = code.replaceAll('_', ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function initials(name: string) {
  const words = name.split(/\s+/).filter((word) => /^\p{L}/u.test(word))
  const letters = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '?').slice(0, 2)
  return letters.toUpperCase()
}
