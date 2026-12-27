import { IconLogout, IconMenu2, IconX } from '@tabler/icons-react'
import { Dialog } from 'radix-ui'
import { Suspense, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { isCurrent, menuFor, tabsFor } from '@/components/layout/menu'
import { Logo } from '@/components/logo'
import { Loading } from '@/components/ui/state'
import { Avatar } from '@/components/ui/tile'
import { useSignOut, type Session } from '@/lib/auth'
import { cn } from '@/lib/cn'
import { label } from '@/lib/format'

export function Shell({ session }: { session: Session }) {
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  const tabs = tabsFor(session, pathname)

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[233px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh border-r bg-white lg:block">
        <Menu session={session} />
      </aside>

      <Dialog.Root open={open} onOpenChange={setOpen}>
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b bg-white px-4 lg:hidden">
          <Logo />
          <Dialog.Trigger aria-label="Open the menu" className="grid size-11 place-items-center rounded-xl hover:bg-canvas">
            <IconMenu2 />
          </Dialog.Trigger>
        </header>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/45 duration-300 ease-out data-[state=closed]:duration-200 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
          <Dialog.Content aria-describedby={undefined} className="fixed inset-y-0 left-0 z-50 w-[280px] bg-white shadow-dialog duration-300 ease-drawer data-[state=closed]:duration-200 motion-reduce:data-[state=closed]:fade-out-0 motion-reduce:data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:slide-out-to-left data-[state=open]:animate-in data-[state=open]:slide-in-from-left">
            <Dialog.Title className="sr-only">Menu</Dialog.Title>
            <Dialog.Close aria-label="Close the menu" className="absolute top-6 right-3 z-10 grid size-11 place-items-center rounded-xl hover:bg-canvas">
              <IconX />
            </Dialog.Close>
            <Menu session={session} onChoose={() => setOpen(false)} />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <main className="mx-auto flex w-full max-w-[1280px] min-w-0 flex-col gap-6 px-4 py-6 sm:px-9 sm:py-8">
        {tabs.length > 0 && (
          <nav aria-label="Pages of the department" className="-mt-2 flex gap-7 overflow-x-auto border-b">
            {tabs.map((tab) => (
              <NavLink key={tab.to} to={tab.to} className={({ isActive }) => cn('-mb-px border-b-2 pt-1.5 pb-3 whitespace-nowrap transition-colors', isActive ? 'border-blue font-semibold text-blue' : 'border-transparent font-medium text-muted hover:text-ink')}>
                {tab.title}
              </NavLink>
            ))}
          </nav>
        )}
        {/* The key starts the animation again on every page. */}
        <div key={pathname} className="flex min-w-0 animate-in flex-col gap-6 duration-200 ease-out fade-in-0 slide-in-from-bottom-2">
          <Suspense fallback={<Loading lines={5} />}><Outlet /></Suspense>
        </div>
      </main>
    </div>
  )
}

function Menu({ session, onChoose }: { session: Session; onChoose?: () => void }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const signOut = useSignOut()
  const isStaff = session.kind === 'employee'

  const person = (
    <>
      <Avatar name={session.display_name} />
      <span className="min-w-0">
        <span className="block truncate font-semibold">{session.display_name}</span>
        <span className="block truncate text-[13px] leading-[18px] font-medium text-muted">{isStaff ? label(session.department ?? 'employee') : session.email}</span>
      </span>
    </>
  )

  return (
    <div className="flex h-full flex-col overflow-y-auto overscroll-none px-5 py-8">
      <div>
        <Logo />
        {isStaff && <div className="mt-1 text-[11px] leading-4 font-bold tracking-[0.11em] text-[#1f4b8f] uppercase">Staff workspace</div>}
      </div>

      <nav aria-label="Main menu" className="mt-7 flex-1">
        {menuFor(session).map((group) => (
          <div key={group.title} className="mb-5">
            {group.title && <div className="px-4 pb-2 text-[11px] leading-4 font-bold tracking-[0.11em] text-[#6b7890] uppercase">{group.title}</div>}
            <ul className="flex flex-col gap-1">
              {group.items.map((item) => {
                const current = isCurrent(session, item, pathname)
                return (
                  <li key={item.title}>
                    <Link
                      to={item.to}
                      onClick={onChoose}
                      aria-current={current ? 'page' : undefined}
                      className={cn('flex h-11 items-center gap-3.5 rounded-xl px-4 transition-colors', current ? 'bg-blue-soft font-semibold text-blue' : 'font-medium text-body hover:bg-canvas')}
                    >
                      <item.icon className={cn('size-5 shrink-0', !current && 'text-muted')} stroke={1.9} aria-hidden />
                      {item.title}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>

      <button
        type="button"
        onClick={async () => {
          if (await signOut()) void navigate('/login')
        }}
        className="flex h-11 items-center gap-2.5 rounded-xl px-2 text-[14px] font-medium text-muted transition-colors hover:text-ink"
      >
        <IconLogout className="size-[18px]" aria-hidden />
        Sign out
      </button>
      <div className="mt-3 border-t pt-4">
        {isStaff ? (
          <div className="flex items-center gap-3">{person}</div>
        ) : (
          <Link to="/profile" onClick={onChoose} aria-current={pathname.startsWith('/profile') ? 'page' : undefined} className="-m-2 flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-canvas aria-[current]:bg-blue-soft">
            {person}
          </Link>
        )}
      </div>
    </div>
  )
}
