// date text
export function toText(iso: string) {
  const [year, month, day] = iso.split('-')
  return day ? `${day}/${month}/${year}` : ''
}

// mask date
export function maskDate(text: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return toText(text)
  const digits = text.replace(/\D/g, '').slice(0, 8)
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/')
}

// iso date
export function toIso(text: string) {
  const [day, month, year] = text.split('/')
  if (year?.length !== 4) return ''
  const date = new Date(Number(year), Number(month) - 1, Number(day))
  return date.getMonth() === Number(month) - 1 && date.getDate() === Number(day) ? `${year}-${month}-${day}` : ''
}

// parse date
export const toDate = (iso?: string) => (iso ? new Date(`${iso}T00:00:00`) : undefined)
