import type { ReactNode } from 'react'

export function PageHeader({ eyebrow, title, action }: { eyebrow?: ReactNode; title: ReactNode; action?: ReactNode }) {
  return (
    <header
      className="flex items-end justify-between gap-3 px-4 pb-4"
      style={{ paddingTop: 'calc(env(safe-area-inset-top) + 20px)' }}
    >
      <div className="min-w-0">
        {eyebrow && <p className="text-[13px] leading-5 font-semibold text-ink-3">{eyebrow}</p>}
        <h1 className="text-[32px] leading-[38px] font-bold tracking-[-0.025em]">{title}</h1>
      </div>
      {action}
    </header>
  )
}

export function EmptyCard({ icon, title, body, children }: { icon: ReactNode; title: string; body?: string; children?: ReactNode }) {
  return (
    <div className="rounded-[20px] bg-surface px-5 pt-8 pb-6 text-center">
      <div className="mx-auto grid size-14 place-items-center rounded-full bg-fill text-ink-2">{icon}</div>
      <h2 className="mt-4 text-[19px] leading-7 font-bold">{title}</h2>
      {body && <p className="mx-auto mt-1.5 max-w-[300px] text-[15px] leading-[22px] text-ink-3">{body}</p>}
      {children}
    </div>
  )
}
