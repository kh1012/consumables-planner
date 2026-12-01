// Google Gemini API 를 fetch 로 직접 부른다(BYOK: 사용자가 넣은 키를 브라우저에서 바로 보낸다)
import type { ConsumableItem, StockMatch } from '../types'

/**
 * 기본 모델. 이름이 고정된 모델은 종료되거나 새 키에 막히는 일이 있어서(2026-12 gemini-2.5-flash 가 새 키에 404),
 * Google 이 늘 최신 Flash 로 돌려 주는 별칭을 쓴다.
 */
export const DEFAULT_GEMINI_MODEL = 'gemini-flash-latest'
/** Google AI Studio 의 API Key 발급 화면 */
export const GEMINI_KEY_URL = 'https://aistudio.google.com/apikey'
const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models'
const TIMEOUT_MS = 90_000
/** 사진이 한 장 늘 때마다 더 기다리는 시간과 최대 기다림 */
const TIMEOUT_PER_EXTRA_IMAGE_MS = 20_000
const MAX_TIMEOUT_MS = 240_000

export type GeminiErrorKind = 'auth' | 'quota' | 'model' | 'network' | 'timeout' | 'blocked' | 'parse' | 'server' | 'unknown'

export interface GeminiErrorExtra {
  /** Google 이 보낸 오류 글 원문 */
  detail?: string
  /** 모델 오류일 때 Google 이 바꾸라고 알려 준 모델 이름 */
  suggestedModel?: string
  /** HTTP 상태 코드 */
  status?: number
}

export class GeminiError extends Error {
  kind: GeminiErrorKind
  detail?: string
  suggestedModel?: string
  status?: number
  constructor(kind: GeminiErrorKind, message: string, extra: GeminiErrorExtra = {}) {
    super(message)
    this.name = 'GeminiError'
    this.kind = kind
    this.detail = extra.detail
    this.suggestedModel = extra.suggestedModel
    this.status = extra.status
  }
}

export interface ImagePayload {
  base64: string
  mimeType: string
}

export interface ExtractInput {
  apiKey: string
  model?: string
  /** 주문내역 캡처. 여러 장이면 한 번의 요청으로 함께 보낸다 */
  images: ImagePayload[]
  items: Pick<ConsumableItem, 'id' | 'name'>[]
  signal?: AbortSignal
  /** 다시 보내거나 다른 모델로 넘어갈 때 화면에 보여 줄 글 */
  onStatus?: (text: string) => void
}

export function buildPrompt(items: Pick<ConsumableItem, 'id' | 'name'>[], imageCount = 1): string {
  const multi =
    imageCount > 1
      ? [
          `8. 이미지는 모두 ${imageCount}장이다. 모든 이미지를 읽고 결과를 하나의 배열로 합친다.`,
          '9. 화면을 내려 가며 여러 장 찍으면 같은 주문 줄이 두 장에 겹쳐 보일 수 있다. 주문일(또는 주문번호), 상품명, 옵션, 수량이 모두 같은 줄이 여러 이미지에 보이면 한 번만 센다. 주문일이나 주문번호가 다르면 다른 주문이므로 더한다.',
        ]
      : []
  const list = items.map((item) => `- itemId: ${JSON.stringify(item.id)}, name: ${JSON.stringify(item.name)}`).join('\n')
  return [
    '너는 쇼핑몰 주문 내역 스크린샷에서 구매한 소모품과 수량을 읽는 도우미다.',
    '',
    '[사용자가 등록한 소모품 목록]',
    list,
    '',
    '[규칙]',
    '1. 이미지에서 주문한 상품명, 옵션, 주문 수량을 읽는다.',
    '2. 각 상품이 위 목록의 어느 소모품과 같은 물건인지 판단한다. 브랜드나 표기가 조금 달라도 같은 종류의 교체용 소모품이면 같은 것으로 본다. 확실하지 않거나 목록에 없는 상품은 넣지 않는다.',
    "3. addedQuantity 는 낱개 수다. 옵션의 묶음 단위('8입', '3개입', '4개 x 2팩' 등)를 낱개 수로 바꾼 값 × 주문 수량으로 계산한다. 예: '칫솔모 4입' 2개 주문이면 8. 묶음 표기가 없으면 주문 수량을 그대로 쓴다.",
    '4. 취소, 반품, 환불된 주문은 넣지 않는다.',
    '5. 같은 소모품이 여러 번 나오면 수량을 합쳐 한 항목으로 만든다.',
    '6. itemId 는 위 목록의 itemId 값을 그대로 쓴다. matchedName 에는 이미지에 적힌 상품명과 옵션을 적는다.',
    '7. JSON 배열만 출력한다. 맞는 상품이 없으면 [] 를 출력한다.',
    ...multi,
  ].join('\n')
}

const RESPONSE_SCHEMA = {
  type: 'ARRAY',
  items: {
    type: 'OBJECT',
    properties: {
      itemId: { type: 'STRING' },
      matchedName: { type: 'STRING' },
      addedQuantity: { type: 'INTEGER' },
    },
    required: ['itemId', 'matchedName', 'addedQuantity'],
  },
}

/**
 * 모델이 답하기 전에 추론하는 양. 캡처에서 상품과 수량을 옮겨 적는 일이라 깊게 추론할 필요가 없고,
 * 추론이 길면 답이 수십 초 늦어진다. Gemini 2.x 는 이 값을 받지 않아 넣지 않는다.
 */
export function thinkingConfigFor(model: string): { thinkingLevel: 'low' } | undefined {
  return /^gemini-2[.-]/.test(model) ? undefined : { thinkingLevel: 'low' }
}

export function buildRequestBody(
  input: Pick<ExtractInput, 'images' | 'items'>,
  thinkingConfig?: ReturnType<typeof thinkingConfigFor>,
) {
  const { images } = input
  // 여러 장이면 각 이미지 앞에 번호를 붙여 모델이 장을 나눠 읽게 한다
  const imageParts = images.flatMap((image, index) => {
    const data = { inlineData: { mimeType: image.mimeType, data: image.base64 } }
    return images.length > 1 ? [{ text: `[이미지 ${index + 1}]` }, data] : [data]
  })
  return {
    contents: [
      {
        role: 'user',
        parts: [...imageParts, { text: buildPrompt(input.items, images.length) }],
      },
    ],
    // temperature 는 기본값 그대로 둔다(Gemini 3 은 1.0 아래로 낮추면 답이 반복되거나 나빠질 수 있다고 안내함)
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
      ...(thinkingConfig ? { thinkingConfig } : {}),
    },
  }
}

/** 고른 모델이 붐비거나 막혔을 때 차례로 넘어갈 모델 */
export const FALLBACK_MODELS = ['gemini-3.5-flash', 'gemini-flash-lite-latest']
/** 붐빔(5xx)일 때 같은 모델로 다시 보내기 전에 기다리는 시간 */
export const RETRY_DELAYS_MS = [2000, 5000]

export interface ExtractResult {
  matches: StockMatch[]
  /** 실제로 답한 모델 */
  model: string
}

/** 기다리다 취소되면 AbortError 를 던진다 */
function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'))
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      window.clearTimeout(timer)
      reject(new DOMException('Aborted', 'AbortError'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

async function generateOnce(input: ExtractInput, model: string, body: string, validIds: Set<string>): Promise<StockMatch[]> {
  const controller = new AbortController()
  let timedOut = false
  const timeout = Math.min(MAX_TIMEOUT_MS, TIMEOUT_MS + Math.max(0, input.images.length - 1) * TIMEOUT_PER_EXTRA_IMAGE_MS)
  const timer = window.setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeout)
  const onAbort = () => controller.abort()
  input.signal?.addEventListener('abort', onAbort, { once: true })

  try {
    let response: Response
    try {
      response = await fetch(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': input.apiKey.trim() },
        body,
        signal: controller.signal,
      })
    } catch (error) {
      if (timedOut) throw new GeminiError('timeout', '응답이 너무 늦어요. 잠시 뒤 다시 시도해 주세요.')
      if (error instanceof DOMException && error.name === 'AbortError') throw error
      throw new GeminiError('network', '네트워크에 연결할 수 없어요. 인터넷 연결을 확인해 주세요.')
    }
    if (!response.ok) throw await toHttpError(response, model)
    const data: unknown = await response.json().catch(() => null)
    return parseGeminiResponse(data, validIds)
  } finally {
    window.clearTimeout(timer)
    input.signal?.removeEventListener('abort', onAbort)
  }
}

/**
 * 주문내역 캡처를 읽어 등록된 소모품의 수량을 돌려준다.
 * 모델이 붐비면(5xx) 잠깐 기다렸다 다시 보내고, 그래도 안 되거나 모델이 막혔거나(404) 한도를 넘으면(429)
 * FALLBACK_MODELS 로 넘어간다. 모두 실패하면 처음 고른 모델의 오류를 던진다.
 */
export async function extractPurchases(input: ExtractInput): Promise<ExtractResult> {
  const primary = (input.model ?? '').trim() || DEFAULT_GEMINI_MODEL
  const models = [primary, ...FALLBACK_MODELS.filter((name) => name !== primary)]
  const validIds = new Set(input.items.map((item) => item.id))
  let firstError: GeminiError | null = null

  for (const [modelIndex, model] of models.entries()) {
    if (modelIndex > 0) input.onStatus?.(`다른 모델(${model})로 다시 읽고 있어요`)
    let thinking = thinkingConfigFor(model)
    for (let attempt = 0; ; attempt++) {
      try {
        const body = JSON.stringify(buildRequestBody(input, thinking))
        const matches = await generateOnce(input, model, body, validIds)
        return { matches, model }
      } catch (error) {
        if (!(error instanceof GeminiError)) throw error
        // 추론 양 설정을 받지 않는 모델이면 빼고 한 번 더 보낸다
        if (thinking && error.status === 400 && error.kind === 'unknown') {
          thinking = undefined
          attempt--
          continue
        }
        const busy = error.kind === 'server' && attempt < RETRY_DELAYS_MS.length
        if (busy) {
          input.onStatus?.(`모델이 붐벼서 다시 보내는 중이에요 (${attempt + 2}번째)`)
          await wait(RETRY_DELAYS_MS[attempt], input.signal)
          continue
        }
        firstError ??= error
        // 붐빔, 막힌 모델, 한도 초과만 다음 모델로 넘어간다
        if (error.kind === 'server' || error.kind === 'model' || error.kind === 'quota') break
        throw error
      }
    }
  }
  throw firstError ?? new GeminiError('unknown', '분석하지 못했어요.')
}

const VERIFY_TIMEOUT_MS = 15_000

/**
 * 모델 정보를 한 번 읽어 키가 맞는지 본다. 생성 요청이 아니라 토큰을 쓰지 않는다.
 * 키가 틀리면 kind 'auth' 인 GeminiError 를 던진다.
 */
export async function verifyApiKey(apiKey: string, model?: string, signal?: AbortSignal): Promise<void> {
  const modelName = (model ?? '').trim() || DEFAULT_GEMINI_MODEL
  const controller = new AbortController()
  let timedOut = false
  const timer = window.setTimeout(() => {
    timedOut = true
    controller.abort()
  }, VERIFY_TIMEOUT_MS)
  const onAbort = () => controller.abort()
  signal?.addEventListener('abort', onAbort, { once: true })
  try {
    let response: Response
    try {
      response = await fetch(`${ENDPOINT}/${encodeURIComponent(modelName)}`, {
        headers: { 'x-goog-api-key': apiKey.trim() },
        signal: controller.signal,
      })
    } catch (error) {
      if (timedOut) throw new GeminiError('timeout', '키를 확인하는 응답이 너무 늦어요.')
      if (error instanceof DOMException && error.name === 'AbortError') throw error
      throw new GeminiError('network', '네트워크에 연결할 수 없어요.')
    }
    if (!response.ok) throw await toHttpError(response, modelName)
  } finally {
    window.clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}

async function toHttpError(response: Response, model: string): Promise<GeminiError> {
  let message = ''
  try {
    const body = (await response.json()) as { error?: { message?: string } }
    message = body.error?.message ?? ''
  } catch {
    // 본문 없음
  }
  const { status } = response
  const extra: GeminiErrorExtra = { detail: message || undefined, status }
  if (/api key not valid|api key expired|api_key_invalid|invalid api key/i.test(message)) {
    return new GeminiError('auth', 'API Key 가 올바르지 않아요. 키를 다시 확인해 주세요.', extra)
  }
  if (status === 401 || status === 403) {
    return new GeminiError('auth', '이 API Key 로는 Gemini 를 쓸 수 없어요. 키를 다시 확인해 주세요.', extra)
  }
  if (status === 404) {
    const suggestedModel = /\buse\s+(?:models\/)?(gemini-[\w.-]*[a-z0-9])/i.exec(message)?.[1]
    const text = /no longer available/i.test(message)
      ? `"${model}" 은 새로 만든 키로는 더 이상 쓸 수 없는 모델이에요.`
      : `모델 "${model}" 을 쓸 수 없어요. 모델 이름을 확인해 주세요.`
    return new GeminiError('model', text, { ...extra, suggestedModel })
  }
  if (status === 429) {
    return new GeminiError('quota', '요청 한도를 넘었어요. 잠시 뒤 다시 시도해 주세요.', extra)
  }
  if (status >= 500) {
    const text = /high demand|overloaded|unavailable/i.test(message)
      ? '지금 Gemini 사용량이 몰려 답하지 못했어요. 잠시 뒤 다시 시도해 주세요.'
      : 'Gemini 서버가 응답하지 않아요. 잠시 뒤 다시 시도해 주세요.'
    return new GeminiError('server', text, extra)
  }
  return new GeminiError('unknown', `요청이 실패했어요 (HTTP ${status})`, extra)
}

interface GeminiPart {
  text?: string
  thought?: boolean
}

interface GeminiResponse {
  promptFeedback?: { blockReason?: string }
  candidates?: { content?: { parts?: GeminiPart[] }; finishReason?: string }[]
}

export function stripCodeFence(text: string): string {
  const fenced = text.trim().match(/```(?:json)?\s*([\s\S]*?)\s*```/i)
  return fenced ? fenced[1] : text.trim()
}

/** 글에서 JSON 배열을 꺼낸다. 코드 블록이나 앞뒤 설명이 붙어 있어도 첫 [ 부터 마지막 ] 까지 읽어 본다 */
export function extractJsonRows(text: string): unknown[] | null {
  const body = stripCodeFence(text)
  const candidates = [body]
  const first = body.indexOf('[')
  const last = body.lastIndexOf(']')
  if (first >= 0 && last > first) candidates.push(body.slice(first, last + 1))
  for (const candidate of candidates) {
    try {
      const parsed: unknown = JSON.parse(candidate)
      if (Array.isArray(parsed)) return parsed
      const items = (parsed as { items?: unknown })?.items
      if (Array.isArray(items)) return items
    } catch {
      // 다음 후보
    }
  }
  return null
}

/** 답의 줄을 등록된 소모품 id 로 바꾸고, 1 이상 수량만 남겨 id 별로 합친다 */
export function mergeMatchRows(rows: unknown[], resolveId: (row: Record<string, unknown>) => string | null): StockMatch[] {
  const merged = new Map<string, StockMatch>()
  for (const row of rows) {
    if (typeof row !== 'object' || row === null) continue
    const r = row as Record<string, unknown>
    const itemId = resolveId(r)
    if (!itemId) continue
    const quantity = Math.round(Number(r.addedQuantity))
    if (!Number.isFinite(quantity) || quantity < 1) continue
    const matchedName = typeof r.matchedName === 'string' ? r.matchedName.trim() : ''
    const prev = merged.get(itemId)
    if (prev) {
      prev.addedQuantity += quantity
      if (matchedName && !prev.matchedName.includes(matchedName)) {
        prev.matchedName = prev.matchedName ? `${prev.matchedName} + ${matchedName}` : matchedName
      }
    } else {
      merged.set(itemId, { itemId, matchedName, addedQuantity: quantity })
    }
  }
  return [...merged.values()]
}

/** Gemini 응답에서 JSON 배열을 꺼내고, 등록된 itemId · 1 이상 수량만 남겨 itemId 별로 합친다 */
export function parseGeminiResponse(data: unknown, validIds: Set<string>): StockMatch[] {
  const response = (data ?? {}) as GeminiResponse
  if (response.promptFeedback?.blockReason) {
    throw new GeminiError('blocked', '이미지를 분석할 수 없다는 응답을 받았어요. 다른 캡처로 시도해 주세요.')
  }
  const candidate = response.candidates?.[0]
  const text = (candidate?.content?.parts ?? [])
    .filter((part) => typeof part.text === 'string' && !part.thought)
    .map((part) => part.text)
    .join('')
  if (!text.trim()) {
    if (candidate?.finishReason === 'SAFETY') {
      throw new GeminiError('blocked', '이미지를 분석할 수 없다는 응답을 받았어요. 다른 캡처로 시도해 주세요.')
    }
    throw new GeminiError('parse', '분석 결과가 비어 있어요. 다시 시도해 주세요.')
  }
  const rows = extractJsonRows(text)
  if (!rows) throw new GeminiError('parse', '분석 결과를 읽지 못했어요. 다시 시도해 주세요.')
  return mergeMatchRows(rows, (r) => (typeof r.itemId === 'string' && validIds.has(r.itemId) ? r.itemId : null))
}
