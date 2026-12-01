// Gemini 앱(휴대폰 앱)에 붙여 넣을 프롬프트와, 앱이 돌려준 답을 읽는 규칙
import { CATEGORIES, type ConsumableItem, type StockMatch } from '../types'
import { isKnownCategory, MAX_CYCLE_DAYS, MAX_NAME_LENGTH, MAX_SPARE } from './items'
import { STORAGE_KEYS } from './storageKeys'

/** Gemini 앱 주소. 앱이 깔려 있으면 iOS 가 앱으로 열어 준다 */
export const GEMINI_APP_URL = 'https://gemini.google.com/app'

type PromptItem = Pick<ConsumableItem, 'id' | 'name' | 'category'>

/**
 * 등록된 소모품(번호, 이름, 분류)과 분류 목록을 넣은 프롬프트. 긴 id 대신 번호와 이름으로 답하게 하고,
 * 목록에 없는 생활 소모품은 분류와 교체 주기를 붙여 새 소모품으로 받는다.
 */
export function buildAppPrompt(items: PromptItem[]): string {
  const list = items.length > 0 ? items.map((item, index) => `${index + 1}. ${item.name} (${item.category})`).join('\n') : '(아직 없음)'
  const sample = items[0]?.name ?? '칫솔모'
  return [
    '첨부한 쇼핑몰 주문내역 캡처에서 생활 소모품을 산 기록을 찾아 정리해 줘.',
    '',
    '[등록한 소모품]',
    list,
    '',
    '[분류]',
    CATEGORIES.join(', '),
    '',
    '[규칙]',
    '1. 먼저 이 메시지에 첨부된 사진이 몇 장인지 센다. 사진이 없으면 photos 를 0 으로 하고 found, new 는 빈 배열로 답한다.',
    '2. 사진마다 주문한 상품명, 옵션, 주문 수량을 모두 읽는다.',
    '3. 등록한 소모품과 같은 물건이면 found 에 넣는다. 브랜드나 표기가 조금 달라도 같은 종류의 교체용 소모품이면 같은 것으로 본다. 종류가 다르면(예: 칫솔모와 치약) 다른 물건이다.',
    '4. 등록한 소모품에 없는 생활 소모품(다 쓰면 다시 사는 물건: 치약, 세제, 필터, 휴지 등)은 new 에 넣고, 분류는 위 [분류] 중 하나로 고른다. 음식, 가전, 옷, 가구처럼 소모품이 아닌 상품은 넣지 않는다.',
    "5. 수량은 낱개 수다. 묶음 단위('8입', '3개입', '4개 x 2팩' 등)를 낱개로 바꾼 값 × 주문 수량으로 계산한다. 묶음 표기가 없으면 주문 수량을 그대로 쓴다.",
    '6. 취소, 반품, 환불된 주문은 넣지 않는다.',
    '7. 캡처가 여러 장이면 모두 읽는다. 화면을 내리며 찍어 같은 주문 줄이 두 장에 겹쳐 보이면 한 번만 센다. 주문일이나 주문번호가 다르면 다른 주문이므로 더한다.',
    '8. 같은 물건이 여러 번 나오면 수량을 합친다.',
    '',
    '[답 형식]',
    '설명 없이 JSON 객체 하나만 코드 블록에 담아 답한다.',
    '- photos: 읽은 사진 수',
    '- found: 등록한 소모품. no 는 위 번호, name 은 위 이름 그대로, matchedName 은 캡처에 적힌 상품명과 옵션, addedQuantity 는 낱개 수',
    '- new: 새 소모품. name 은 브랜드와 종류만 남긴 짧은 이름(예: 센소다인 치약), category 는 위 분류 중 하나, cycleDays 는 하나를 다 쓰는 데 보통 걸리는 날 수, matchedName 은 캡처에 적힌 상품명과 옵션, quantity 는 낱개 수',
    '예시:',
    '```json',
    JSON.stringify({
      photos: 1,
      found: items.length > 0 ? [{ no: 1, name: sample, matchedName: `${sample} 4입`, addedQuantity: 8 }] : [],
      new: [{ name: 'OO 치약', category: '욕실', cycleDays: 45, matchedName: 'OO 치약 100g, 3개', quantity: 3 }],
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

/** 답에서 새로 등록할 소모품 */
export interface NewItemFromAnswer {
  name: string
  category: string
  cycleDays: number
  matchedName: string
  quantity: number
}

export interface AppAnswer {
  /** Gemini 가 읽었다고 한 사진 수. 사진 수를 묻지 않은 옛 프롬프트의 답이면 null */
  photos: number | null
  matches: StockMatch[]
  newItems: NewItemFromAnswer[]
}

const MAX_NEW_ITEMS = 30
const DEFAULT_CYCLE_DAYS = 30

function stripCodeFence(text: string): string {
  const fenced = text.trim().match(/```(?:json)?\s*([\s\S]*?)\s*```/i)
  return fenced ? fenced[1] : text.trim()
}

/** 비교용 이름: 공백을 빼고 소문자로 */
function nameKey(name: string): string {
  return name.replace(/\s+/g, '').toLowerCase()
}

function toCount(value: unknown): number {
  const n = Math.round(Number(value))
  return Number.isFinite(n) ? n : 0
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

interface AnswerJson {
  found: unknown[]
  newRows: unknown[]
  photos: number | null
}

/** 답에서 JSON 을 꺼낸다. 객체 답(photos, found, new)과 옛 답(배열, others)을 모두 읽는다 */
function readAnswerJson(answer: string): AnswerJson | null {
  const body = stripCodeFence(answer)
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
    if (Array.isArray(parsed)) return { found: parsed, newRows: [], photos: null }
    if (typeof parsed !== 'object' || parsed === null) continue
    const value = parsed as Record<string, unknown>
    const found = Array.isArray(value.found) ? value.found : Array.isArray(value.items) ? value.items : null
    const newRows = [value.new, value.others].flatMap((rows) => (Array.isArray(rows) ? rows : []))
    const count = value.photos === undefined || value.photos === null ? Number.NaN : Number(value.photos)
    const photos = Number.isFinite(count) ? Math.max(0, Math.round(count)) : null
    if (found || newRows.length > 0 || photos !== null) return { found: found ?? [], newRows, photos }
  }
  return null
}

/**
 * Gemini 앱이 돌려준 답을 읽는다. found 는 등록한 소모품으로 찾아 수량을 합치고
 * (이름이 같으면 이름, 아니면 보낸 때의 번호, 그다음 이름이 서로 들어 있으면 그 소모품),
 * new 는 새로 등록할 소모품으로 돌려준다. new 인데 이름이 등록한 소모품과 같으면 그 소모품에 더한다.
 * found 인데 소모품을 찾지 못한 줄도 버리지 않고 새 소모품(분류 기타)으로 넘긴다. 읽을 수 없으면 Error 를 던진다.
 */
export function parseAppAnswer(answer: string, items: PromptItem[], snapshotIds: string[] | null): AppAnswer {
  const json = readAnswerJson(answer)
  if (!json) throw new Error('결과를 읽지 못했어요. Gemini 답의 코드 블록을 통째로 복사했는지 확인해 주세요.')
  const byName = new Map(items.map((item) => [nameKey(item.name), item.id]))
  const current = new Set(items.map((item) => item.id))
  const order = snapshotIds ?? items.map((item) => item.id)

  const resolveFound = (row: Record<string, unknown>): string | null => {
    const key = nameKey(text(row.name))
    if (key && byName.has(key)) return byName.get(key) ?? null
    const no = Number(row.no)
    if (Number.isInteger(no) && no >= 1) {
      const id = order[no - 1]
      if (id && current.has(id)) return id
    }
    if (typeof row.itemId === 'string' && current.has(row.itemId)) return row.itemId
    // 이름을 줄이거나 늘려 답한 경우(예: 칫솔모 → 오랄비 칫솔모)
    if (key) {
      const loose = items.filter((item) => {
        const itemKey = nameKey(item.name)
        return itemKey.includes(key) || key.includes(itemKey)
      })
      if (loose.length === 1) return loose[0].id
    }
    return null
  }

  const matches = new Map<string, StockMatch>()
  const addMatch = (itemId: string, matchedName: string, quantity: number) => {
    const prev = matches.get(itemId)
    if (!prev) {
      matches.set(itemId, { itemId, matchedName, addedQuantity: quantity })
      return
    }
    prev.addedQuantity += quantity
    if (matchedName && !prev.matchedName.includes(matchedName)) {
      prev.matchedName = prev.matchedName ? `${prev.matchedName} + ${matchedName}` : matchedName
    }
  }

  const newItems = new Map<string, NewItemFromAnswer>()
  const addNew = (row: Record<string, unknown>, quantity: number) => {
    const matchedName = text(row.matchedName)
    const name = (text(row.name) || matchedName).slice(0, MAX_NAME_LENGTH)
    if (!name) return
    const known = byName.get(nameKey(name))
    if (known) {
      addMatch(known, matchedName, quantity)
      return
    }
    const key = nameKey(name)
    const prev = newItems.get(key)
    if (prev) {
      prev.quantity += quantity
      if (matchedName && !prev.matchedName.includes(matchedName)) prev.matchedName = `${prev.matchedName} + ${matchedName}`
      return
    }
    const category = text(row.category)
    const cycle = toCount(row.cycleDays)
    newItems.set(key, {
      name,
      category: isKnownCategory(category) ? category : '기타',
      cycleDays: cycle >= 1 ? Math.min(MAX_CYCLE_DAYS, cycle) : DEFAULT_CYCLE_DAYS,
      matchedName,
      quantity,
    })
  }

  for (const raw of json.found) {
    if (typeof raw !== 'object' || raw === null) continue
    const row = raw as Record<string, unknown>
    const quantity = toCount(row.addedQuantity ?? row.quantity)
    if (quantity < 1) continue
    const itemId = resolveFound(row)
    if (itemId) addMatch(itemId, text(row.matchedName), quantity)
    else addNew(row, quantity)
  }
  for (const raw of json.newRows) {
    if (typeof raw !== 'object' || raw === null) continue
    const row = raw as Record<string, unknown>
    const quantity = toCount(row.quantity ?? row.addedQuantity)
    if (quantity >= 1) addNew(row, quantity)
  }

  const cap = (n: number) => Math.min(MAX_SPARE, n)
  return {
    photos: json.photos,
    matches: [...matches.values()].map((match) => ({ ...match, addedQuantity: cap(match.addedQuantity) })),
    newItems: [...newItems.values()].slice(0, MAX_NEW_ITEMS).map((item) => ({ ...item, quantity: cap(item.quantity) })),
  }
}

/** 답에 소모품을 하나도 찾지 못했을 때 보여 줄 글. photos 로 사진이 안 붙은 경우를 가른다 */
export function emptyAnswerMessage(photos: number | null): string {
  if (photos === 0) {
    return 'Gemini 가 사진을 받지 못했어요. Gemini 입력 칸에 사진이 함께 붙었는지 확인해 주세요. 붙지 않으면 공유 창으로 보내거나 Gemini 에서 사진을 첨부해 다시 보내요.'
  }
  if (photos === null) {
    return 'Gemini 가 소모품을 찾지 못했어요. 보낸 메시지에 사진이 붙어 있었는지 확인해 주세요.'
  }
  return `사진 ${photos}장에서 산 소모품을 찾지 못했어요. 상품명과 수량이 보이는 주문내역 화면인지 확인해 주세요.`
}
