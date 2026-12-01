// Gemini 앱(API 가 아닌 휴대폰 앱)에 붙여 넣을 프롬프트와, 앱이 돌려준 답을 읽는 규칙
import { extractJsonRows, mergeMatchRows } from '../services/gemini'
import type { ConsumableItem, StockMatch } from '../types'
import { STORAGE_KEYS } from './storageKeys'

/** Gemini 앱 주소. 앱이 깔려 있으면 iOS 가 앱으로 열어 준다 */
export const GEMINI_APP_URL = 'https://gemini.google.com/app'

type PromptItem = Pick<ConsumableItem, 'id' | 'name'>

/** 등록된 소모품에 번호를 붙여 넣은 프롬프트. 긴 id 대신 번호와 이름으로 답하게 한다 */
export function buildAppPrompt(items: PromptItem[]): string {
  const list = items.map((item, index) => `${index + 1}. ${item.name}`).join('\n')
  const sample = items[0]?.name ?? '칫솔모'
  return [
    '첨부한 쇼핑몰 주문내역 캡처에서 아래 소모품을 산 기록을 찾아 수량을 알려 줘.',
    '',
    '[소모품 목록]',
    list,
    '',
    '[규칙]',
    '1. 주문한 상품명, 옵션, 주문 수량을 읽는다.',
    '2. 각 상품이 위 목록의 어느 소모품과 같은 물건인지 판단한다. 브랜드나 표기가 조금 달라도 같은 종류의 교체용 소모품이면 같은 것으로 본다. 확실하지 않거나 목록에 없는 상품은 넣지 않는다.',
    "3. 수량은 낱개 수다. 묶음 단위('8입', '3개입', '4개 x 2팩' 등)를 낱개로 바꾼 값 × 주문 수량으로 계산한다. 묶음 표기가 없으면 주문 수량을 그대로 쓴다.",
    '4. 취소, 반품, 환불된 주문은 넣지 않는다.',
    '5. 캡처가 여러 장이면 모두 읽는다. 화면을 내리며 찍어 같은 주문 줄이 두 장에 겹쳐 보이면 한 번만 센다. 주문일이나 주문번호가 다르면 다른 주문이므로 더한다.',
    '6. 같은 소모품이 여러 번 나오면 수량을 합친다.',
    '',
    '[답 형식]',
    '설명 없이 JSON 배열 하나만 코드 블록에 담아 답한다. no 는 위 목록 번호, name 은 위 목록 이름 그대로, matchedName 은 캡처에 적힌 상품명과 옵션, addedQuantity 는 낱개 수다. 맞는 상품이 없으면 [] 만 답한다.',
    '예시:',
    '```json',
    JSON.stringify([{ no: 1, name: sample, matchedName: `${sample} 4입`, addedQuantity: 8 }]),
    '```',
  ].join('\n')
}

/** Gemini 로 보낸 뒤 이 시간이 지나면 돌아와도 결과 붙여넣기 창을 저절로 열지 않는다 */
export const APP_SESSION_MAX_AGE_MS = 30 * 60 * 1000

interface AppSession {
  ids: string[]
  at: number
  /** Gemini 로 보냈고 아직 결과를 붙여 넣지 않음 */
  pending: boolean
}

function readSession(): AppSession | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEYS.appPrompt) ?? 'null') as Partial<AppSession> | null
    if (!parsed || !Array.isArray(parsed.ids) || !parsed.ids.every((id) => typeof id === 'string')) return null
    return { ids: parsed.ids, at: Number(parsed.at) || 0, pending: parsed.pending === true }
  } catch {
    return null
  }
}

function writeSession(session: AppSession): void {
  try {
    localStorage.setItem(STORAGE_KEYS.appPrompt, JSON.stringify(session))
  } catch {
    // 저장 공간이 막혀도 지금 목록 순서로 읽는다
  }
}

/** Gemini 로 보낼 때의 순서를 남긴다. 앱을 오가는 사이 iOS 가 이 앱을 닫아도 번호를 맞추고, 돌아오면 결과 창을 다시 연다 */
export function saveAppPromptSnapshot(items: PromptItem[]): void {
  writeSession({ ids: items.map((item) => item.id), at: Date.now(), pending: true })
}

export function loadAppPromptSnapshot(): string[] | null {
  return readSession()?.ids ?? null
}

/** 보낸 지 오래되지 않았고 아직 결과를 붙여 넣지 않았으면 true */
export function hasPendingAppSession(now = Date.now()): boolean {
  const session = readSession()
  return Boolean(session?.pending && now - session.at < APP_SESSION_MAX_AGE_MS)
}

/** 결과를 붙여 넣었거나 사용자가 창을 닫으면 저절로 다시 열지 않게 한다. 번호 순서는 남겨 둔다 */
export function finishAppSession(): void {
  const session = readSession()
  if (session?.pending) writeSession({ ...session, pending: false })
}

/**
 * Gemini 앱이 돌려준 답을 소모품 수량으로 바꾼다. 이름이 그대로 맞으면 이름으로,
 * 아니면 번호로(프롬프트를 복사한 때의 순서, 없으면 지금 순서) 찾는다. 읽을 수 없으면 Error 를 던진다.
 */
export function parseAppResult(text: string, items: PromptItem[], snapshotIds: string[] | null): StockMatch[] {
  const rows = extractJsonRows(text)
  if (!rows) throw new Error('결과를 읽지 못했어요. Gemini 답의 코드 블록을 통째로 복사했는지 확인해 주세요.')
  const byName = new Map(items.map((item) => [item.name.trim(), item.id]))
  const current = new Set(items.map((item) => item.id))
  const order = snapshotIds ?? items.map((item) => item.id)
  return mergeMatchRows(rows, (row) => {
    const name = typeof row.name === 'string' ? row.name.trim() : ''
    if (name && byName.has(name)) return byName.get(name) ?? null
    const no = Number(row.no)
    if (Number.isInteger(no) && no >= 1) {
      const id = order[no - 1]
      if (id && current.has(id)) return id
    }
    if (typeof row.itemId === 'string' && current.has(row.itemId)) return row.itemId
    return null
  })
}
