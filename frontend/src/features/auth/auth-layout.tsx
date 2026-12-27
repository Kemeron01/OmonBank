import { IconArrowsExchange, IconCheck, IconCreditCard, IconFileDescription, IconShieldCheck, IconUser, type Icon } from '@tabler/icons-react'
import { useEffect, type ReactNode } from 'react'
import { BankCard } from '@/components/bank-card'
import { brandGradient, Rings } from '@/components/brand'
import { Logo } from '@/components/logo'
import { cn } from '@/lib/cn'

type Point = [Icon, title: string, text: string]

const points: Record<'login' | 'register', { title: string; list: Point[] }> = {
  login: {
    title: 'Accounts, cards, transfers and loans in one place',
    list: [
      [IconCreditCard, 'Physical and virtual cards', 'Set limits and freeze a card at any time'],
      [IconArrowsExchange, 'Several currencies', 'Exchange money between your own accounts'],
      [IconShieldCheck, 'Every payment is checked', 'Unusual operations are held for review'],
    ],
  },
  register: {
    title: 'Open your account in three steps',
    list: [
      [IconUser, 'Create a profile', 'Your data and contacts'],
      [IconFileDescription, 'Add a document', 'Passport, ID card or company certificate'],
      [IconCheck, 'Get the approval', 'Then open an account and order a card'],
    ],
  },
}

export function AuthLayout({ kind, title, wide, children }: { kind: 'login' | 'register'; title: string; wide?: boolean; children: ReactNode }) {
  const about = points[kind]
  useEffect(() => {
    document.title = `${title} · OmonBank`
  }, [title])

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside className={cn('relative hidden overflow-hidden text-white lg:block', brandGradient)}>
        <Rings className="absolute inset-y-0 left-0 h-full w-[180%] opacity-40" />
        <div className="sticky top-0 flex h-dvh flex-col justify-between gap-8 p-14 xl:px-16">
          <Logo light size="full" />
          <div className="flex flex-col gap-8">
            <h2 className="max-w-md animate-in text-[40px] leading-[50px] font-bold tracking-[-0.035em] text-balance duration-500 ease-out fade-in-0 slide-in-from-bottom-3">{about.title}</h2>
            <ul className="flex flex-col gap-5">
              {about.list.map(([Icon, name, text], index) => (
                <li key={name} style={{ animationDelay: `${(index + 1) * 70}ms` }} className="flex animate-in items-center gap-4 duration-500 ease-out fill-mode-backwards fade-in-0 slide-in-from-bottom-3">
                  <span className="grid size-12 shrink-0 place-items-center rounded-[14px] border border-white/20 bg-white/15">
                    <Icon className="size-[22px]" aria-hidden />
                  </span>
                  <span>
                    <span className="block text-base font-semibold">{name}</span>
                    <span className="block text-[14px] leading-5 text-white/85">{text}</span>
                  </span>
                </li>
              ))}
            </ul>
            {kind === 'login' && <BankCard holder="Omon customer" className="max-w-[328px] animate-in border delay-300 duration-500 ease-out fill-mode-backwards fade-in-0 slide-in-from-bottom-3 border-white/25 shadow-dialog max-[900px]:hidden [@media(max-height:820px)]:hidden" />}
          </div>
          <p className="flex items-center gap-2 text-[13px] text-white/85">
            <IconShieldCheck className="size-4" aria-hidden />
            Student project. This is not a real bank.
          </p>
        </div>
      </aside>

      <main className="flex flex-col items-center justify-center gap-6 px-4 py-10">
        <div className="lg:hidden"><Logo /></div>
        <div className={cn('flex w-full animate-in flex-col gap-5 rounded-[20px] border bg-white p-6 shadow-[0_12px_36px_rgb(20_34_61/0.08)] duration-300 ease-out fade-in-0 slide-in-from-bottom-2 sm:p-8', wide ? 'max-w-[640px]' : 'max-w-[520px]')}>
          <h1 className="text-[32px] leading-[42px] font-bold tracking-[-0.03em]">{title}</h1>
          {children}
        </div>
        <p className="text-[13px] text-muted lg:hidden">Student project. This is not a real bank.</p>
      </main>
    </div>
  )
}
