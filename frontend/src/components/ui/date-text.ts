/** Dates are "2001-05-14" in the API and "14/05/2001" in the field. */
export function toText(iso: string) {
  const [year, month, day] = iso.split('-')
  return day ? `${day}/${month}/${year}` : ''
}

/** Adds slashes while the date is typed. A browser can also fill in "2001-05-14". */
export function maskDate(text: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return toText(text)
  const digits = text.replace(/\D/g, '').slice(0, 8)
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/')
}

/** "14/05/2001" -> "2001-05-14", or "" if there is no such day. */
export function toIso(text: string) {
  const [day, month, year] = text.split('/')
  if (year?.length !== 4) return ''
  const date = new Date(Number(year), Number(month) - 1, Number(day))
  return date.getMonth() === Number(month) - 1 && date.getDate() === Number(day) ? `${year}-${month}-${day}` : ''
}

export const toDate = (iso?: string) => (iso ? new Date(`${iso}T00:00:00`) : undefined)
