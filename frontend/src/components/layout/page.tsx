import { IconArrowLeft } from '@tabler/icons-react'
import { useEffect, type ReactNode } from 'react'
import { Link } from 'react-router'

interface Props {
  title: string
  text?: string
  back?: string
  actions?: ReactNode
  children: ReactNode
}

// page layout
export function Page({ title, text, back, actions, children }: Props) {
  useEffect(() => {
    document.title = `${title} · OmonBank`
  }, [title])

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          {back && (
            <Link to={back} className="mb-1 inline-flex items-center gap-1.5 text-[14px] font-semibold text-blue hover:text-blue-dark">
              <IconArrowLeft className="size-4" aria-hidden />
              Back
            </Link>
          )}
          <h1 className="text-[28px] leading-9 font-bold tracking-[-0.03em] break-words sm:text-[32px] sm:leading-[42px]">{title}</h1>
          {text && <p className="mt-1 text-muted">{text}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
      </header>
      {children}
    </>
  )
}
