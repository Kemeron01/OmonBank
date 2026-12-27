import { Status } from '@/components/ui/status'
import type { Bank } from '@/types/bank'

/** An open application waits for Onboarding first and for Compliance after that. */
export function ApplicationStage({ status, check }: { status: Bank['ApplicationStatus']; check?: 'passed' | 'failed' }) {
  if (status !== 'submitted' || !check) return <Status value={status} text={status === 'submitted' ? 'Waits for a data check' : undefined} />
  return <Status value={check === 'passed' ? 'held' : 'failed'} text={check === 'passed' ? 'Waits for Compliance' : 'Data check failed'} />
}
