import type { Bank } from '@/types/bank'

type Person = Pick<Bank['Customer'], 'type' | 'first_name' | 'last_name' | 'company_name'>

export function nameOf(customer: Person) {
  return customer.type === 'corporate' ? (customer.company_name ?? '') : `${customer.first_name} ${customer.last_name}`
}

export const documentNames: Record<Bank['IdentityDocument']['type'], string> = {
  passport: 'Passport',
  id_card: 'ID card',
  company_certificate: 'Company certificate',
}

/** The step of a new customer: 0 documents, 1 bank review, 2 open an account. */
export const firstSteps = ['Add documents', 'Bank review', 'Open an account']
