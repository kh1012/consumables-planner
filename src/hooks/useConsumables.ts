import { useCallback, useMemo } from 'react'
import { applyStock, createItem, markReplaced, normalizeItem, normalizeItems } from '../lib/items'
import { jsonCodec } from '../lib/localStore'
import { STORAGE_KEYS } from '../lib/storageKeys'
import type { ConsumableItem, ItemDraft, StockMatch } from '../types'
import { useLocalStorage } from './useLocalStorage'

const EMPTY: ConsumableItem[] = []
const itemsCodec = jsonCodec(normalizeItems)

export function useConsumables() {
  const [items, setItems] = useLocalStorage(STORAGE_KEYS.items, EMPTY, itemsCodec)

  const add = useCallback(
    (draft: ItemDraft) => {
      const item = createItem(draft)
      setItems((prev) => [...prev, item])
      return item
    },
    [setItems],
  )

  const update = useCallback(
    (id: string, patch: Partial<Omit<ConsumableItem, 'id'>>) => {
      setItems((prev) => prev.map((item) => (item.id === id ? (normalizeItem({ ...item, ...patch }) ?? item) : item)))
    },
    [setItems],
  )

  /** 되돌리기용: 저장해 둔 품목을 그대로 다시 넣는다 */
  const restore = useCallback(
    (snapshot: ConsumableItem) => {
      setItems((prev) =>
        prev.some((item) => item.id === snapshot.id)
          ? prev.map((item) => (item.id === snapshot.id ? snapshot : item))
          : [...prev, snapshot],
      )
    },
    [setItems],
  )

  const remove = useCallback(
    (id: string) => {
      setItems((prev) => prev.filter((item) => item.id !== id))
    },
    [setItems],
  )

  /** 교체 완료를 기록하고 바뀌기 전 · 뒤 품목을 돌려준다 */
  const replace = useCallback(
    (id: string, today: string) => {
      let before: ConsumableItem | undefined
      let after: ConsumableItem | undefined
      setItems((prev) =>
        prev.map((item) => {
          if (item.id !== id) return item
          before = item
          after = markReplaced(item, today)
          return after
        }),
      )
      return before && after ? { before, after } : null
    },
    [setItems],
  )

  const addStock = useCallback(
    (matches: StockMatch[]) => {
      let summary = { changed: 0, total: 0 }
      setItems((prev) => {
        const result = applyStock(prev, matches)
        summary = { changed: result.changed, total: result.total }
        return result.items
      })
      return summary
    },
    [setItems],
  )

  const replaceAll = useCallback((next: ConsumableItem[]) => setItems(next), [setItems])
  const clearAll = useCallback(() => setItems(EMPTY), [setItems])

  return useMemo(
    () => ({ items, add, update, restore, remove, replace, addStock, replaceAll, clearAll }),
    [items, add, update, restore, remove, replace, addStock, replaceAll, clearAll],
  )
}

export type ConsumablesApi = ReturnType<typeof useConsumables>
