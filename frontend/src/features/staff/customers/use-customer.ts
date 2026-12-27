import { useApi } from '@/lib/data'
import type { Bank } from '@/types/bank'

export const useCustomer = (id: string | null | undefined) => useApi<Bank['CustomerForStaff']>(id ? `/staff/customers/${id}` : null)
