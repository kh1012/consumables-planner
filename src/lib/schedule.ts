import type { ConsumableItem, UrgencyStatus } from '../types'
import { addDays, diffDays } from './date'

/** 이 일수 이하로 남으면 임박 */
export const SOON_DAYS = 7
/** 여분이 없고 이 일수 안에 교체할 품목은 구매 필요 */
export const PURCHASE_WINDOW_DAYS = 14

export interface Schedule {
  /** 다음 교체 예정일 (lastReplacedAt + cycleDays) */
  nextDate: string
  /** 오늘부터 다음 교체일까지 남은 일수. 0 은 오늘, 음수는 지난 일수 */
  daysLeft: number
  /** 주기 중 지난 비율 0 ~ 1 */
  elapsedRatio: number
  status: UrgencyStatus
}

type ScheduleInput = Pick<ConsumableItem, 'cycleDays' | 'lastReplacedAt'>

export function getSchedule(item: ScheduleInput, today: string): Schedule {
  const cycle = Math.max(1, item.cycleDays)
  const nextDate = addDays(item.lastReplacedAt, cycle)
  const daysLeft = diffDays(today, nextDate)
  const elapsedRatio = Math.min(1, Math.max(0, (cycle - daysLeft) / cycle))
  return { nextDate, daysLeft, elapsedRatio, status: statusOf(daysLeft) }
}

export function statusOf(daysLeft: number): UrgencyStatus {
  if (daysLeft <= 0) return 'overdue'
  if (daysLeft <= SOON_DAYS) return 'soon'
  return 'ok'
}

export function dDayLabel(daysLeft: number): string {
  if (daysLeft > 0) return `D-${daysLeft}`
  if (daysLeft === 0) return 'D-Day'
  return `D+${-daysLeft}`
}

export function remainingText(daysLeft: number): string {
  if (daysLeft > 0) return `${daysLeft}일 남음`
  if (daysLeft === 0) return '오늘 교체'
  return `${-daysLeft}일 지남`
}

export function needsPurchase(item: ConsumableItem, today: string): boolean {
  return item.spareCount === 0 && getSchedule(item, today).daysLeft <= PURCHASE_WINDOW_DAYS
}

export interface ScheduledItem {
  item: ConsumableItem
  schedule: Schedule
}

/** 다음 교체일이 가까운 순. 같으면 이름 순 */
export function sortByUrgency(items: ConsumableItem[], today: string): ScheduledItem[] {
  return items
    .map((item) => ({ item, schedule: getSchedule(item, today) }))
    .sort((a, b) => a.schedule.daysLeft - b.schedule.daysLeft || a.item.name.localeCompare(b.item.name, 'ko'))
}
