import { ExternalLink, ScanLine, ShoppingCart } from 'lucide-react'
import { useMemo } from 'react'
import { Button } from '../components/Button'
import { EmptyCard, PageHeader } from '../components/PageHeader'
import { DdayBadge } from '../components/status'
import { coupangSearchUrl } from '../lib/coupang'
import { formatDate } from '../lib/date'
import { needsPurchase, PURCHASE_WINDOW_DAYS, sortByUrgency } from '../lib/schedule'
import type { ConsumableItem } from '../types'

export interface ShoppingViewProps {
  items: ConsumableItem[]
  today: string
  onEdit: (id: string) => void
  onImport: () => void
}

export function ShoppingView({ items, today, onEdit, onImport }: ShoppingViewProps) {
  const list = useMemo(
    () => sortByUrgency(items.filter((item) => needsPurchase(item, today)), today),
    [items, today],
  )

  return (
    <>
      <PageHeader eyebrow={`여분이 없고 ${PURCHASE_WINDOW_DAYS}일 안에 바꿀 품목`} title="구매 필요" />
      <div className="px-4">
        {list.length === 0 ? (
          <EmptyCard
            icon={<ShoppingCart size={26} />}
            title="지금 살 것이 없어요"
            body={`여분이 없는 품목은 교체 ${PURCHASE_WINDOW_DAYS}일 전부터 여기에 나와요.`}
          />
        ) : (
          <>
            <ul className="overflow-hidden rounded-[20px] bg-surface">
              {list.map(({ item, schedule }, index) => (
                <li key={item.id} className={`flex items-center gap-3 py-3 pr-3 pl-4 ${index > 0 ? 'border-t border-line' : ''}`}>
                  <button
                    type="button"
                    onClick={() => onEdit(item.id)}
                    aria-label={`${item.name} 고치기`}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="block truncate text-[16px] leading-6 font-semibold">{item.name}</span>
                    <span className="mt-1 flex items-center gap-2 text-[13px] text-ink-3">
                      <DdayBadge daysLeft={schedule.daysLeft} status={schedule.status} size="sm" />
                      <span className="truncate">{formatDate(schedule.nextDate, today)} 교체</span>
                    </span>
                  </button>
                  <a
                    href={coupangSearchUrl(item.name)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="pressable inline-flex h-9 shrink-0 items-center gap-1 rounded-[10px] bg-fill px-3 text-[14px] font-semibold text-ink"
                  >
                    쿠팡 검색
                    <ExternalLink size={14} strokeWidth={2.4} className="text-ink-3" />
                  </a>
                </li>
              ))}
            </ul>

            <div className="mt-4 rounded-[20px] bg-surface p-4">
              <p className="text-[14px] leading-5 text-ink-2">
                샀다면 주문내역 캡처를 Gemini 앱으로 읽어 여분 재고를 한 번에 채울 수 있어요. 여러 장도 함께 보낼 수 있어요.
              </p>
              <Button variant="secondary" block className="mt-3" onClick={onImport}>
                <ScanLine size={18} />
                주문내역 입고
              </Button>
            </div>
          </>
        )}
      </div>
    </>
  )
}
