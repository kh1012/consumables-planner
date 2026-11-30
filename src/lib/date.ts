// 날짜는 모두 기기 시간대 기준의 YYYY-MM-DD 문자열로 다룬다

const DAY_MS = 86_400_000
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

export function toISODate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function todayISO(now: Date = new Date()): string {
  return toISODate(now)
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function isISODate(value: unknown): value is string {
  return typeof value === 'string' && ISO_DATE.test(value) && toISODate(parseISODate(value)) === value
}

export function addDays(iso: string, days: number): string {
  const date = parseISODate(iso)
  date.setDate(date.getDate() + days)
  return toISODate(date)
}

/** to - from 의 달력 일수. 서머타임 영향을 받지 않게 UTC 로 센다 */
export function diffDays(from: string, to: string): number {
  const [y1, m1, d1] = from.split('-').map(Number)
  const [y2, m2, d2] = to.split('-').map(Number)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / DAY_MS)
}

/** 12월 4일 (목), 올해가 아니면 2027년 3월 1일 (월) */
export function formatDate(iso: string, today?: string): string {
  const date = parseISODate(iso)
  const md = `${date.getMonth() + 1}월 ${date.getDate()}일 (${WEEKDAYS[date.getDay()]})`
  if (today && today.slice(0, 4) !== iso.slice(0, 4)) return `${date.getFullYear()}년 ${md}`
  return md
}

/** 12월 1일 */
export function formatMonthDay(iso: string): string {
  const date = parseISODate(iso)
  return `${date.getMonth() + 1}월 ${date.getDate()}일`
}

/** 12월 1일 월요일 */
export function formatToday(iso: string): string {
  const date = parseISODate(iso)
  return `${date.getMonth() + 1}월 ${date.getDate()}일 ${WEEKDAYS[date.getDay()]}요일`
}

/** 2026. 12. 1. */
export function formatCompact(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return `${y}. ${m}. ${d}.`
}
