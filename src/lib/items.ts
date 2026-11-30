import { CATEGORIES, type ConsumableItem, type ItemDraft, type StockMatch } from '../types'
import { isISODate, todayISO } from './date'
import { newId } from './id'

export const MAX_CYCLE_DAYS = 3650
export const MAX_SPARE = 999
export const MAX_NAME_LENGTH = 60

function toInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, Math.round(n)))
}

/** 저장소 · 백업 파일에서 읽은 값을 ConsumableItem 으로 맞춘다. 이름이 없으면 버린다 */
export function normalizeItem(raw: unknown, today: string = todayISO()): ConsumableItem | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  const name = typeof r.name === 'string' ? r.name.trim().slice(0, MAX_NAME_LENGTH) : ''
  if (!name) return null
  const history = Array.isArray(r.history) ? r.history.filter(isISODate).sort() : []
  return {
    id: typeof r.id === 'string' && r.id.trim() ? r.id : newId(),
    name,
    category: typeof r.category === 'string' && r.category.trim() ? r.category.trim() : '기타',
    cycleDays: toInt(r.cycleDays, 30, 1, MAX_CYCLE_DAYS),
    lastReplacedAt: isISODate(r.lastReplacedAt) ? r.lastReplacedAt : today,
    spareCount: toInt(r.spareCount, 0, 0, MAX_SPARE),
    history,
  }
}

export function normalizeItems(raw: unknown): ConsumableItem[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const result: ConsumableItem[] = []
  for (const entry of raw) {
    const item = normalizeItem(entry)
    if (!item) continue
    if (seen.has(item.id)) item.id = newId()
    seen.add(item.id)
    result.push(item)
  }
  return result
}

export function createItem(draft: ItemDraft): ConsumableItem {
  const item = normalizeItem({ ...draft, id: newId(), history: [] })
  if (!item) throw new Error('품목명이 비어 있어요')
  return item
}

/**
 * 교체 완료: 마지막 교체일을 오늘로 바꾸고, 이전 교체일은 history 에 넣고,
 * 여분이 있으면 1 줄인다(0 아래로 내려가지 않음)
 */
export function markReplaced(item: ConsumableItem, today: string): ConsumableItem {
  return {
    ...item,
    lastReplacedAt: today,
    history: [...item.history, item.lastReplacedAt],
    spareCount: Math.max(0, item.spareCount - 1),
  }
}

/** 같은 itemId 는 합쳐서 여분 재고에 더한다. 바뀐 품목 수도 돌려준다 */
export function applyStock(
  items: ConsumableItem[],
  matches: StockMatch[],
): { items: ConsumableItem[]; changed: number; total: number } {
  const add = new Map<string, number>()
  for (const m of matches) {
    const qty = Math.floor(m.addedQuantity)
    if (!(qty > 0)) continue
    add.set(m.itemId, (add.get(m.itemId) ?? 0) + qty)
  }
  let changed = 0
  let total = 0
  const next = items.map((item) => {
    const qty = add.get(item.id)
    if (!qty) return item
    changed += 1
    total += qty
    return { ...item, spareCount: Math.min(MAX_SPARE, item.spareCount + qty) }
  })
  return { items: next, changed, total }
}

export function isKnownCategory(value: string): boolean {
  return (CATEGORIES as readonly string[]).includes(value)
}
