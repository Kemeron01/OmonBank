import { expect, test } from 'vitest'
import { formatDate, formatMoney, formatPercent, formatRate, initials, label, parseMoney, shortAccount } from '@/lib/format'

test('shows money from the smallest unit', () => {
  expect(formatMoney(1025, 'USD')).toBe('10.25 USD')
  expect(formatMoney(125000, 'USD')).toBe('1,250.00 USD')
  expect(formatMoney(1_248_000_000, 'UZS')).toBe('12,480,000 UZS')
  expect(formatMoney(1_248_000_050, 'UZS')).toBe('12,480,000.50 UZS')
  expect(formatMoney(0, 'EUR')).toBe('0.00 EUR')
})

test('reads money without rounding errors', () => {
  expect(parseMoney('1,250.5')).toBe(125050)
  expect(parseMoney(' 0.29 ')).toBe(29)
  expect(parseMoney('19.99')).toBe(1999)
  expect(parseMoney('12 480 000')).toBe(1_248_000_000)
  for (const wrong of ['', '-5', '1.234', 'abc', '1e5', '.', '1.2.3']) expect(parseMoney(wrong)).toBeNull()
})

test('shows rates, percents, dates and names', () => {
  expect(formatRate('12050.0000')).toBe('12,050.00')
  expect(formatRate('163.4055')).toBe('163.4055')
  expect(formatPercent('24.0000')).toBe('24%')
  expect(formatPercent('0.4300')).toBe('0.43%')
  expect(formatDate('2026-12-26')).toBe('26 Dec 2026')
  expect(shortAccount('20208000100000014821')).toBe('•• 4821')
  expect(label('core_banking')).toBe('Core banking')
  expect(initials('Aziz Ro‘ziyev')).toBe('AR')
  expect(initials('Omon')).toBe('OM')
})
