import { Lead } from '@/components/ui/table'
import { Avatar } from '@/components/ui/tile'
import { nameOf } from '@/features/profile/customer'
import { useCustomer } from '@/features/staff/customers/use-customer'

// customer cell
export function CustomerLead({ id, text }: { id: string | undefined; text?: string }) {
  const customer = useCustomer(id)
  const name = customer.data ? nameOf(customer.data) : `Customer No. ${id ?? '…'}`
  return <Lead icon={<Avatar name={customer.data ? name : '•'} />} title={name} text={text} />
}
