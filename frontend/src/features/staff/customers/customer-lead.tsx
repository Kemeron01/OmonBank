import { Lead } from '@/components/ui/table'
import { Avatar } from '@/components/ui/tile'
import { nameOf } from '@/features/profile/customer'
import { useCustomer } from '@/features/staff/customers/use-customer'

/** The API gives only the number of a customer, so the name is loaded and cached. */
export function CustomerLead({ id, text }: { id: string | undefined; text?: string }) {
  const customer = useCustomer(id)
  const name = customer.data ? nameOf(customer.data) : `Customer No. ${id ?? '…'}`
  return <Lead icon={<Avatar name={customer.data ? name : '•'} />} title={name} text={text} />
}
