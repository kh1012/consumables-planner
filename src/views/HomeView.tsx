import { PackageOpen, Plus, ScanLine } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button, IconButton } from '../components/Button'
import { ItemCard } from '../components/ItemCard'
import { EmptyCard, PageHeader } from '../components/PageHeader'
import { STATUS_STYLE } from '../components/statusStyle'
import { formatToday } from '../lib/date'
import { type ItemPreset, ITEM_PRESETS } from '../lib/presets'
import { sortByUrgency } from '../lib/schedule'
import { CATEGORIES, type ConsumableItem, type UrgencyStatus } from '../types'

const ALL = '전체'

export interface HomeViewProps {
  items: ConsumableItem[]
  today: string
  onAdd: (preset?: ItemPreset) => void
  onEdit: (id: string) => void
  onReplace: (id: string) => void
  onDelete: (id: string) => void
  onImport: () => void
}

export function HomeView({ items, today, onAdd, onEdit, onReplace, onDelete, onImport }: HomeViewProps) {
  const [category, setCategory] = useState(ALL)
  // 왼쪽으로 밀어 삭제 단추를 연 카드. 한 번에 하나만 연다
  const [swipedId, setSwipedId] = useState<string | null>(null)
  const scheduled = useMemo(() => sortByUrgency(items, today), [items, today])

  const categories = useMemo(() => {
    const used = new Set(items.map((item) => item.category))
    const known = CATEGORIES.filter((c) => used.has(c))
    const custom = [...used].filter((c) => !(CATEGORIES as readonly string[]).includes(c)).sort()
    return [...known, ...custom]
  }, [items])

  const activeCategory = categories.includes(category) ? category : ALL
  const visible = activeCategory === ALL ? scheduled : scheduled.filter((s) => s.item.category === activeCategory)

  const counts = useMemo(() => {
    const result: Record<UrgencyStatus, number> = { overdue: 0, soon: 0, ok: 0 }
    for (const { schedule } of scheduled) result[schedule.status] += 1
    return result
  }, [scheduled])

  return (
    <>
      <PageHeader
        eyebrow={formatToday(today)}
        title="소모품"
        action={
          items.length > 0 ? (
            <IconButton label="소모품 추가" onClick={() => onAdd()}>
              <Plus size={22} strokeWidth={2.4} />
            </IconButton>
          ) : null
        }
      />

      {items.length === 0 ? (
        <div className="px-4">
          <EmptyCard
            icon={<PackageOpen size={26} />}
            title="등록된 소모품이 없어요"
            body="칫솔모나 정수기 필터처럼 주기적으로 바꾸는 물건을 추가하면 교체일을 챙겨 드려요."
          >
            <Button size="lg" block className="mt-5" onClick={() => onAdd()}>
              <Plus size={20} strokeWidth={2.4} />
              소모품 추가
            </Button>
            <Button size="lg" block variant="secondary" className="mt-2" onClick={onImport}>
              <ScanLine size={19} strokeWidth={2.2} />
              주문내역으로 등록
            </Button>
          </EmptyCard>

          <h2 className="mt-7 mb-2 px-1 text-[13px] font-semibold text-ink-3">자주 쓰는 항목으로 시작</h2>
          <ul className="overflow-hidden rounded-[20px] bg-surface">
            {ITEM_PRESETS.map((preset, index) => (
              <li key={preset.name} className={index > 0 ? 'border-t border-line' : ''}>
                <button
                  type="button"
                  onClick={() => onAdd(preset)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-150 active:bg-fill"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-medium">{preset.name}</span>
                    <span className="block text-[13px] text-ink-3">
                      {preset.category}, {preset.cycleDays}일 주기
                    </span>
                  </span>
                  <Plus size={19} className="shrink-0 text-ink-3" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="px-4">
          <div className="grid grid-cols-3 gap-2">
            {(['overdue', 'soon', 'ok'] as const).map((status) => (
              <div key={status} className="rounded-2xl bg-surface px-3 py-2.5">
                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-ink-3">
                  <span className={`size-2 rounded-full ${STATUS_STYLE[status].dot}`} />
                  {STATUS_STYLE[status].label}
                </div>
                <div className="mt-0.5 text-[24px] leading-8 font-bold tabular-nums">{counts[status]}</div>
              </div>
            ))}
          </div>

          {categories.length > 1 && (
            <div className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4" role="tablist" aria-label="카테고리">
              {[ALL, ...categories].map((option) => {
                const active = option === activeCategory
                return (
                  <button
                    key={option}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setCategory(option)}
                    className={`pressable h-8 shrink-0 rounded-full px-3.5 text-[14px] font-semibold ${
                      active ? 'bg-primary text-on-primary' : 'bg-surface text-ink-2'
                    }`}
                  >
                    {option}
                  </button>
                )
              })}
            </div>
          )}

          <ul className="mt-3 flex flex-col gap-2.5">
            {visible.map(({ item, schedule }) => (
              <ItemCard
                key={item.id}
                item={item}
                schedule={schedule}
                today={today}
                onOpen={() => onEdit(item.id)}
                onReplace={() => onReplace(item.id)}
                swipeOpen={swipedId === item.id}
                onSwipeOpenChange={(open) => setSwipedId((prev) => (open ? item.id : prev === item.id ? null : prev))}
                onDelete={() => {
                  setSwipedId(null)
                  onDelete(item.id)
                }}
              />
            ))}
          </ul>
        </div>
      )}

      {items.length > 0 && (
        <button
          type="button"
          onClick={onImport}
          className="pressable fixed z-20 flex h-[52px] items-center gap-2 rounded-full bg-primary pr-5 pl-4 text-[16px] font-semibold text-on-primary shadow-[0_8px_24px_rgb(0_0_0/0.2)]"
          style={{
            bottom: 'calc(env(safe-area-inset-bottom) + var(--tabbar-h) + 14px)',
            right: 'max(16px, calc(50vw - 224px))',
          }}
        >
          <ScanLine size={21} strokeWidth={2.2} />
          주문내역 입고
        </button>
      )}
    </>
  )
}
