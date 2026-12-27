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
