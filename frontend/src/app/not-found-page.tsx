import { IconArrowLeft, IconError404 } from '@tabler/icons-react'
import { Link } from 'react-router'
import { Page } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Empty } from '@/components/ui/state'

// missing page
export function NotFoundPage() {
  return (
    <Page title="Page not found">
      <Card>
        <Empty icon={IconError404} tone="amber" title="There is no such page" text="Check the address or open another page from the menu.">
          <Button asChild><Link to="/"><IconArrowLeft />To the start</Link></Button>
        </Empty>
      </Card>
    </Page>
  )
}
