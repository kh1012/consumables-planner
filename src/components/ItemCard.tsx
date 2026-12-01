import { Check } from 'lucide-react'
import { formatDate } from '../lib/date'
import { remainingText, type Schedule } from '../lib/schedule'
import type { ConsumableItem } from '../types'
import { Button } from './Button'
import { CycleBar, DdayBadge, MetaDot } from './status'
import { SwipeRow } from './SwipeRow'

export interface ItemCardProps {
  item: ConsumableItem
  schedule: Schedule
  today: string
  onOpen: () => void
  onReplace: () => void
  /** 왼쪽으로 밀어 삭제 단추가 나와 있는지 */
  swipeOpen: boolean
  onSwipeOpenChange: (open: boolean) => void
  onDelete: () => void
}

export function ItemCard({ item, schedule, today, onOpen, onReplace, swipeOpen, onSwipeOpenChange, onDelete }: ItemCardProps) {
  const overdue = schedule.status === 'overdue'
  return (
    <li>
      <SwipeRow open={swipeOpen} onOpenChange={onSwipeOpenChange} actionLabel={`${item.name} 삭제`} onAction={onDelete}>
        <button
          type="button"
          onClick={onOpen}
          aria-label={`${item.name} 고치기`}
          className="pressable-soft block w-full rounded-[20px] bg-surface p-4 text-left"
        >
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-[17px] leading-6 font-semibold tracking-[-0.01em]">{item.name}</h3>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[13px] leading-5 text-ink-3">
                <span>{item.category}</span>
                <MetaDot />
                <span>{item.cycleDays}일 주기</span>
                <MetaDot />
                <span className={item.spareCount === 0 ? 'font-semibold text-warn-ink' : ''}>
                  {item.spareCount === 0 ? '여분 없음' : `여분 ${item.spareCount}개`}
                </span>
              </p>
            </div>
            <DdayBadge daysLeft={schedule.daysLeft} status={schedule.status} />
          </div>
          <CycleBar ratio={schedule.elapsedRatio} status={schedule.status} className="mt-3.5" />
          <div className="mt-3 flex h-9 items-center pr-[92px] text-[14px] leading-5 text-ink-2">
            <span className="truncate">
              <span className="font-medium text-ink">{formatDate(schedule.nextDate, today)}</span>
              {schedule.daysLeft === 0 ? ', 오늘 교체' : ` 교체, ${remainingText(schedule.daysLeft)}`}
            </span>
          </div>
        </button>
        <Button
          size="sm"
          variant={overdue ? 'primary' : 'secondary'}
          onClick={onReplace}
          aria-label={`${item.name} 교체 완료`}
          className="absolute right-4 bottom-4"
        >
          <Check size={17} strokeWidth={2.6} />
          교체
        </Button>
      </SwipeRow>
    </li>
  )
}
