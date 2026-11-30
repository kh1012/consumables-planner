import type { BackupFile, ConsumableItem } from '../types'
import { normalizeItems } from './items'

export function buildBackup(items: ConsumableItem[], now: Date = new Date()): BackupFile {
  return { app: 'consumables-planner', version: 1, exportedAt: now.toISOString(), items }
}

export function backupFileName(today: string): string {
  return `consumables-backup-${today}.json`
}

/** 백업 파일 글을 읽어 품목 목록으로 바꾼다. 형식이 맞지 않으면 한국어 메시지로 예외를 던진다 */
export function parseBackup(text: string): ConsumableItem[] {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('JSON 파일이 아니에요.')
  }
  const rawItems = Array.isArray(data)
    ? data
    : typeof data === 'object' && data !== null && Array.isArray((data as { items?: unknown }).items)
      ? (data as { items: unknown[] }).items
      : null
  if (!rawItems) throw new Error('소모품 플래너 백업 파일이 아니에요.')
  const items = normalizeItems(rawItems)
  if (rawItems.length > 0 && items.length === 0) throw new Error('파일에서 읽을 수 있는 소모품이 없어요.')
  return items
}

export type SaveResult = 'shared' | 'downloaded' | 'cancelled'

/**
 * 휴대폰에서는 공유 시트(파일에 저장)로, 컴퓨터에서는 다운로드로 저장한다.
 * 공유 시트는 사용자 탭 안에서 바로 불러야 하므로 앞에서 await 하지 않는다.
 */
export async function saveBackup(items: ConsumableItem[], today: string): Promise<SaveResult> {
  const name = backupFileName(today)
  const json = JSON.stringify(buildBackup(items), null, 2)
  const file = new File([json], name, { type: 'application/json' })
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false

  if (coarse && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name })
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
      // 공유가 막히면 다운로드로 저장한다
    }
  }

  const url = URL.createObjectURL(file)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.rel = 'noopener'
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 4000)
  return 'downloaded'
}
