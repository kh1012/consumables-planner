import type { Category } from '../types'

export interface ItemPreset {
  name: string
  category: Category
  cycleDays: number
}

/** 빈 화면과 추가 화면에서 한 번에 채우는 자주 쓰는 항목 */
export const ITEM_PRESETS: ItemPreset[] = [
  { name: '칫솔모', category: '욕실', cycleDays: 90 },
  { name: '면도날', category: '욕실', cycleDays: 30 },
  { name: '샤워기 필터', category: '욕실', cycleDays: 60 },
  { name: '정수기 필터', category: '주방', cycleDays: 60 },
  { name: '수세미', category: '주방', cycleDays: 30 },
  { name: '공기청정기 필터', category: '생활', cycleDays: 180 },
]

export const CYCLE_PRESETS = [14, 30, 60, 90, 180, 365]
