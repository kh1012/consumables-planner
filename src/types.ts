/** LocalStorage `consumables_items` 에 배열로 저장하는 소모품 하나 */
export interface ConsumableItem {
  /** UUID */
  id: string
  /** 품목명 (예: 오랄비 칫솔모, 브리타 필터) */
  name: string
  /** 카테고리 (욕실, 주방, 생활, 기타) */
  category: string
  /** 교체 주기 (일 단위) */
  cycleDays: number
  /** 마지막 교체일 (YYYY-MM-DD) */
  lastReplacedAt: string
  /** 보유 중인 여분 재고 수량 */
  spareCount: number
  /** 과거 교체 일자 기록 (YYYY-MM-DD[], 오래된 순) */
  history: string[]
}

export const CATEGORIES = ['욕실', '주방', '생활', '기타'] as const
export type Category = (typeof CATEGORIES)[number]

/** 새로 만들거나 고칠 때 화면에서 받는 값 */
export type ItemDraft = Pick<ConsumableItem, 'name' | 'category' | 'cycleDays' | 'lastReplacedAt' | 'spareCount'>

/** Gemini 가 주문 내역 이미지에서 찾은 항목 */
export interface StockMatch {
  itemId: string
  matchedName: string
  addedQuantity: number
}

/** 남은 일수에 따른 상태: 여유(7일 초과) · 임박(D-7 ~ D-1) · 초과(D-Day 와 D+) */
export type UrgencyStatus = 'ok' | 'soon' | 'overdue'

export interface BackupFile {
  app: 'consumables-planner'
  version: 1
  exportedAt: string
  items: ConsumableItem[]
}
