import { Link } from 'react-router'
import { Button } from '@/components/ui/button'

// open link
export function OpenLink({ to, title = 'Open' }: { to: string; title?: string }) {
  return <Button asChild variant="link"><Link to={to}>{title}</Link></Button>
}
