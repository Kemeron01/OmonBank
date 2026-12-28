import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { expect, test } from 'vitest'
import { DateField } from '@/components/ui/date-field'
import { maskDate, toIso } from '@/components/ui/date-text'
import { Field, SelectField } from '@/components/ui/field'
import { formatAccount, formatDocument, formatPhone, formatRegistration, maskAmount, plainPhone } from '@/lib/format'

test('a chosen option of a select stays chosen inside a form', async () => {
  function Form() {
    const [kind, setKind] = useState('passport')
    return <form><SelectField label="Document type" value={kind} onChange={setKind} choices={[{ value: 'passport', title: 'Passport' }, { value: 'id_card', title: 'ID card' }]} /><output>{kind || 'EMPTY'}</output></form>
  }
  render(<Form />)
  fireEvent.keyDown(screen.getByRole('combobox', { name: 'Document type' }), { key: 'ArrowDown' })
  fireEvent.keyDown(await screen.findByRole('option', { name: 'ID card' }), { key: 'Enter' })
  await waitFor(() => expect(screen.getByText('id_card')).toBeInTheDocument())
  expect(screen.queryByText('EMPTY')).not.toBeInTheDocument()
  expect(screen.getByRole('combobox', { name: 'Document type' })).toHaveTextContent('ID card')
})

// test form
function Dates({ max }: { max?: string }) {
  const [date, setDate] = useState('')
  return <><DateField label="Birth date" value={date} onChange={setDate} max={max} /><output>{date || 'none'}</output></>
}

test('an empty field says what is wrong until the text changes', () => {
  function Form() {
    const [name, setName] = useState('')
    const [date, setDate] = useState('')
    return <form><Field label="Name" required value={name} onChange={setName} /><DateField label="Day" required value={date} onChange={setDate} /></form>
  }
  const { container } = render(<Form />)
  expect(container.querySelector('form')!.checkValidity()).toBe(false)
  fireEvent.invalid(screen.getByLabelText('Name'))
  fireEvent.invalid(screen.getByLabelText('Day'))
  expect(screen.getAllByText('Fill in this field.')).toHaveLength(2)
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Aziz' } })
  expect(screen.getAllByText('Fill in this field.')).toHaveLength(1)
})

test('a date can be typed and must exist', () => {
  render(<Dates max="2026-12-27" />)
  const field = screen.getByLabelText<HTMLInputElement>('Birth date')
  fireEvent.focus(field)
  fireEvent.change(field, { target: { value: '31022001' } })
  expect(field.value).toBe('31/02/2001')
  expect(screen.getByText('none')).toBeInTheDocument()
  expect(field.validationMessage).toContain('Enter a date')
  fireEvent.change(field, { target: { value: '14052001' } })
  expect(screen.getByText('2001-05-14')).toBeInTheDocument()
  expect(field.validationMessage).toBe('')
  fireEvent.change(field, { target: { value: '01012030' } })
  expect(field.validationMessage).toContain('or earlier')
})

test('a date can be chosen through years, months and days', async () => {
  render(<Dates max="2026-12-27" />)
  fireEvent.click(screen.getByRole('button', { name: 'Open the calendar: Birth date' }))
  fireEvent.click(await screen.findByRole('button', { name: 'December 2026' }))
  for (let page = 0; page < 2; page++) fireEvent.click(screen.getByRole('button', { name: 'Previous' }))
  fireEvent.click(screen.getByRole('button', { name: '2001' }))
  fireEvent.click(screen.getByRole('button', { name: 'May' }))
  fireEvent.click(screen.getByRole('button', { name: /14(th)? May 2001|May 14(th)?, 2001/ }))
  expect(screen.getByText('2001-05-14')).toBeInTheDocument()
})

test('a mask formats what is typed', () => {
  function Sum() {
    const [text, setText] = useState('')
    return <Field label="Sum" value={text} onChange={setText} mask={maskAmount} />
  }
  render(<Sum />)
  fireEvent.change(screen.getByLabelText('Sum'), { target: { value: '1250000.5' } })
  expect(screen.getByLabelText('Sum')).toHaveValue('1,250,000.5')
})

test('numbers are written in groups', () => {
  expect(formatAccount('20208000100000014821')).toBe('2020 8000 1000 0001 4821')
  expect(formatPhone('+998901234567')).toBe('+998 90 123 45 67')
  expect(formatPhone('998901')).toBe('+998 90 1')
  expect(formatPhone('+12025550123')).toBe('+120 255 501 23')
  expect(formatPhone('901234567')).toBe('90 123 45 67')
  expect(plainPhone('+998 90 123 45 67')).toBe('+998901234567')
  expect(plainPhone('90 123 45 67')).toBe('+998901234567')
  expect(formatDocument('ab1234567')).toBe('AB 1234567')
  expect(formatRegistration('305418227')).toBe('305 418 227')
  expect(maskDate('2001-05-14')).toBe('14/05/2001')
  expect(toIso('30/02/2001')).toBe('')
})
