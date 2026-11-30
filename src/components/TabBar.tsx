import { House, Settings, ShoppingCart } from 'lucide-react'

export type TabId = 'home' | 'buy' | 'settings'

const TABS = [
  { id: 'home', label: '홈', Icon: House },
  { id: 'buy', label: '구매 필요', Icon: ShoppingCart },
  { id: 'settings', label: '설정', Icon: Settings },
] as const

export function TabBar({ tab, onChange, buyCount }: { tab: TabId; onChange: (tab: TabId) => void; buyCount: number }) {
  return (
    <nav
      aria-label="주요 화면"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/92 backdrop-blur-xl backdrop-saturate-150"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="mx-auto flex h-[var(--tabbar-h)] max-w-[480px]">
        {TABS.map(({ id, label, Icon }) => {
          const active = id === tab
          return (
            <button
              key={id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onChange(id)}
              className={`flex flex-1 flex-col items-center justify-center gap-[3px] text-[10.5px] leading-none font-semibold ${
                active ? 'text-ink' : 'text-ink-3'
              }`}
            >
              <span className="relative">
                <Icon size={25} strokeWidth={active ? 2.2 : 1.8} />
                {id === 'buy' && buyCount > 0 && (
                  <span className="absolute -top-1 -right-3 grid h-[17px] min-w-[17px] place-items-center rounded-full bg-bad px-1 text-[11px] leading-none font-bold text-white tabular-nums">
                    {buyCount > 99 ? '99+' : buyCount}
                  </span>
                )}
              </span>
              {label}
            </button>
          )
        })}
      </div>
    </nav>
  )
}
