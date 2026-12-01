// Gemini 앱(API 가 아닌 휴대폰 앱)에 붙여 넣을 프롬프트와, 앱이 돌려준 답을 읽는 규칙
import { mergeMatchRows, stripCodeFence } from '../services/gemini'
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
    '1. 먼저 이 메시지에 첨부된 사진이 몇 장인지 센다. 사진이 없으면 photos 를 0 으로 하고 found, others 는 빈 배열로 답한다.',
    '2. 사진마다 주문한 상품명, 옵션, 주문 수량을 모두 읽는다.',
    '3. 각 상품이 위 목록의 어느 소모품과 같은 물건인지 판단한다. 브랜드나 표기가 조금 달라도 같은 종류의 교체용 소모품이면 같은 것으로 보고 found 에 넣는다. 목록에 없거나 확실하지 않은 상품은 빼지 말고 others 에 넣는다.',
    "4. 수량은 낱개 수다. 묶음 단위('8입', '3개입', '4개 x 2팩' 등)를 낱개로 바꾼 값 × 주문 수량으로 계산한다. 묶음 표기가 없으면 주문 수량을 그대로 쓴다.",
    '5. 취소, 반품, 환불된 주문은 어디에도 넣지 않는다.',
    '6. 캡처가 여러 장이면 모두 읽는다. 화면을 내리며 찍어 같은 주문 줄이 두 장에 겹쳐 보이면 한 번만 센다. 주문일이나 주문번호가 다르면 다른 주문이므로 더한다.',
    '7. 같은 소모품이 여러 번 나오면 found 에서 수량을 합친다.',
    '',
    '[답 형식]',
    '설명 없이 JSON 객체 하나만 코드 블록에 담아 답한다.',
    '- photos: 읽은 사진 수',
    '- found: 목록과 같은 상품. no 는 위 목록 번호, name 은 위 목록 이름 그대로, matchedName 은 캡처에 적힌 상품명과 옵션, addedQuantity 는 낱개 수',
    '- others: 목록과 맞추지 못한 상품. matchedName 은 캡처에 적힌 상품명과 옵션, quantity 는 낱개 수',
    '예시:',
    '```json',
    JSON.stringify({
      photos: 2,
      found: [{ no: 1, name: sample, matchedName: `${sample} 4입`, addedQuantity: 8 }],
      others: [{ matchedName: '목록에 없는 상품 2개입', quantity: 2 }],
    }),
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

/** 답에서 목록과 맞추지 못한 상품. 사용자가 더할 소모품을 고른다 */
export interface AppOther {
  matchedName: string
  quantity: number
}

export interface AppAnswer {
  /** Gemini 가 읽었다고 한 사진 수. 옛 프롬프트의 배열 답이면 null */
  photos: number | null
  matches: StockMatch[]
  others: AppOther[]
}

const MAX_OTHERS = 30

/** 답에서 JSON 을 꺼낸다. 객체 답(photos, found, others)과 옛 프롬프트의 배열 답을 모두 읽는다 */
function readAnswerJson(text: string): { rows: unknown[]; others: unknown[]; photos: number | null } | null {
  const body = stripCodeFence(text)
  const candidates = [body]
  const objectStart = body.indexOf('{')
  const objectEnd = body.lastIndexOf('}')
  if (objectStart >= 0 && objectEnd > objectStart) candidates.push(body.slice(objectStart, objectEnd + 1))
  const arrayStart = body.indexOf('[')
  const arrayEnd = body.lastIndexOf(']')
  if (arrayStart >= 0 && arrayEnd > arrayStart) candidates.push(body.slice(arrayStart, arrayEnd + 1))
  for (const candidate of candidates) {
    let parsed: unknown
    try {
      parsed = JSON.parse(candidate)
    } catch {
      continue
    }
    if (Array.isArray(parsed)) return { rows: parsed, others: [], photos: null }
    if (typeof parsed !== 'object' || parsed === null) continue
    const value = parsed as Record<string, unknown>
    const rows = Array.isArray(value.found) ? value.found : Array.isArray(value.items) ? value.items : null
    const others = Array.isArray(value.others) ? value.others : null
    const count = value.photos === undefined || value.photos === null ? NaN : Number(value.photos)
    const photos = Number.isFinite(count) ? Math.max(0, Math.round(count)) : null
    if (rows || others || photos !== null) return { rows: rows ?? [], others: others ?? [], photos }
  }
  return null
}

function toOther(row: unknown, quantityKey: 'quantity' | 'addedQuantity'): AppOther | null {
  if (typeof row !== 'object' || row === null) return null
  const r = row as Record<string, unknown>
  const quantity = Math.round(Number(r[quantityKey] ?? r.quantity))
  const matchedName = [r.matchedName, r.name].find((v): v is string => typeof v === 'string' && v.trim() !== '')?.trim()
  if (!matchedName || !Number.isFinite(quantity) || quantity < 1) return null
  return { matchedName, quantity }
}

/**
 * Gemini 앱이 돌려준 답을 소모품 수량으로 바꾼다. 이름이 그대로 맞으면 이름으로,
 * 아니면 번호로(프롬프트를 복사한 때의 순서, 없으면 지금 순서) 찾는다.
 * found 인데 소모품을 찾지 못한 줄은 버리지 않고 others 로 넘긴다. 읽을 수 없으면 Error 를 던진다.
 */
export function parseAppAnswer(text: string, items: PromptItem[], snapshotIds: string[] | null): AppAnswer {
  const answer = readAnswerJson(text)
  if (!answer) throw new Error('결과를 읽지 못했어요. Gemini 답의 코드 블록을 통째로 복사했는지 확인해 주세요.')
  const byName = new Map(items.map((item) => [item.name.trim(), item.id]))
  const current = new Set(items.map((item) => item.id))
  const order = snapshotIds ?? items.map((item) => item.id)
  const resolve = (row: Record<string, unknown>): string | null => {
    const name = typeof row.name === 'string' ? row.name.trim() : ''
    if (name && byName.has(name)) return byName.get(name) ?? null
    const no = Number(row.no)
    if (Number.isInteger(no) && no >= 1) {
      const id = order[no - 1]
      if (id && current.has(id)) return id
    }
    if (typeof row.itemId === 'string' && current.has(row.itemId)) return row.itemId
    return null
  }
  const resolved: unknown[] = []
  const others: AppOther[] = []
  for (const row of answer.rows) {
    if (typeof row === 'object' && row !== null && resolve(row as Record<string, unknown>)) {
      resolved.push(row)
      continue
    }
    const other = toOther(row, 'addedQuantity')
    if (other) others.push(other)
  }
  for (const row of answer.others) {
    const other = toOther(row, 'quantity')
    if (other) others.push(other)
  }
  return {
    photos: answer.photos,
    matches: mergeMatchRows(resolved, resolve),
    others: others.slice(0, MAX_OTHERS),
  }
}

/** 답에 소모품을 하나도 찾지 못했을 때 보여 줄 글. photos 로 사진이 안 붙은 경우를 가른다 */
export function emptyAnswerMessage(photos: number | null): string {
  if (photos === 0) {
    return 'Gemini 가 사진을 받지 못했어요. Gemini 입력 칸에 사진이 함께 붙었는지 확인해 주세요. 붙지 않으면 공유 창으로 보내거나 Gemini 에서 사진을 첨부해 다시 보내요.'
  }
  if (photos === null) {
    return 'Gemini 가 맞는 상품을 찾지 못했어요. 보낸 메시지에 사진이 붙어 있었는지 확인해 주세요.'
  }
  return `사진 ${photos}장에서 주문한 상품을 찾지 못했어요. 상품명과 수량이 보이는 주문내역 화면인지 확인해 주세요.`
}
