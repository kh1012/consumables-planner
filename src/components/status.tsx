import { dDayLabel } from '../lib/schedule'
import type { UrgencyStatus } from '../types'
import { STATUS_STYLE } from './statusStyle'

export function DdayBadge({
  daysLeft,
  status,
  size = 'md',
}: {
  daysLeft: number
  status: UrgencyStatus
  size?: 'md' | 'sm'
}) {
  const box = size === 'sm' ? 'h-[22px] rounded-md px-1.5 text-[12px]' : 'h-[26px] rounded-lg px-2 text-[13px]'
  return (
    <span className={`inline-flex shrink-0 items-center font-bold tabular-nums ${box} ${STATUS_STYLE[status].badge}`}>
      {dDayLabel(daysLeft)}
    </span>
  )
}

/** 주기 중 지난 비율. 교체일에 가까울수록 차오르고, 지나면 가득 찬다 */
export function CycleBar({ ratio, status, className = '' }: { ratio: number; status: UrgencyStatus; className?: string }) {
  const percent = Math.round(ratio * 100)
  return (
    <div
      role="progressbar"
      aria-label="교체 주기 진행"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className={`h-1.5 overflow-hidden rounded-full bg-fill ${className}`}
    >
      <div
        className={`h-full rounded-full transition-[width] duration-500 ease-out ${STATUS_STYLE[status].bar}`}
        style={{ width: `${Math.max(percent, 4)}%` }}
      />
    </div>
  )
}

export function MetaDot() {
  return <span aria-hidden className="inline-block size-[3px] shrink-0 rounded-full bg-ink-3/70" />
}
