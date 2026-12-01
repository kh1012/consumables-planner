import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  buildPrompt,
  buildRequestBody,
  DEFAULT_GEMINI_MODEL,
  extractPurchases,
  GeminiError,
  parseGeminiResponse,
  thinkingConfigFor,
  verifyApiKey,
} from '../services/gemini'
import { perImageBudget } from './image'
import { normalizeApiKey } from './apiKey'
import {
  APP_SESSION_MAX_AGE_MS,
  buildAppPrompt,
  finishAppSession,
  hasPendingAppSession,
  loadAppPromptSnapshot,
  emptyAnswerMessage,
  parseAppAnswer,
  saveAppPromptSnapshot,
} from './appPrompt'
import type { ConsumableItem } from '../types'
import { buildBackup, parseBackup } from './backup'
import { coupangSearchUrl } from './coupang'
import { addDays, diffDays, formatDate, isISODate } from './date'
import { applyStock, markReplaced, normalizeItem, normalizeItems } from './items'
import { withObjectParticle } from './josa'
import { dDayLabel, getSchedule, needsPurchase, sortByUrgency } from './schedule'

const base: ConsumableItem = {
  id: 'a',
  name: '칫솔모',
  category: '욕실',
  cycleDays: 30,
  lastReplacedAt: '2026-11-01',
  spareCount: 2,
  history: [],
}

describe('date', () => {
  it('달을 넘겨 더하고 일수를 센다', () => {
    expect(addDays('2026-11-25', 10)).toBe('2026-12-05')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(diffDays('2026-12-01', '2026-12-05')).toBe(4)
    expect(diffDays('2026-12-05', '2026-12-01')).toBe(-4)
    expect(diffDays('2028-02-28', '2028-03-01')).toBe(2)
  })

  it('YYYY-MM-DD 만 날짜로 받는다', () => {
    expect(isISODate('2026-12-01')).toBe(true)
    expect(isISODate('2026-02-30')).toBe(false)
    expect(isISODate('2026-1-01')).toBe(false)
    expect(isISODate(20261201)).toBe(false)
  })

  it('올해가 아니면 연도를 붙인다', () => {
    expect(formatDate('2026-12-04', '2026-12-01')).toBe('12월 4일 (금)')
    expect(formatDate('2027-01-04', '2026-12-01')).toBe('2027년 1월 4일 (월)')
  })
})

describe('schedule', () => {
  it('남은 일수로 여유 · 임박 · 초과를 나눈다', () => {
    // 11-01 + 30 = 12-01
    expect(getSchedule(base, '2026-11-23')).toMatchObject({ nextDate: '2026-12-01', daysLeft: 8, status: 'ok' })
    expect(getSchedule(base, '2026-11-24').status).toBe('soon')
    expect(getSchedule(base, '2026-11-30').status).toBe('soon')
    expect(getSchedule(base, '2026-12-01').status).toBe('overdue')
    expect(getSchedule(base, '2026-12-03')).toMatchObject({ daysLeft: -2, status: 'overdue', elapsedRatio: 1 })
  })

  it('D-Day 표기', () => {
    expect(dDayLabel(3)).toBe('D-3')
    expect(dDayLabel(0)).toBe('D-Day')
    expect(dDayLabel(-5)).toBe('D+5')
  })

  it('다음 교체일이 가까운 순으로 정렬한다', () => {
    const items = [
      { ...base, id: 'late', name: '늦음', lastReplacedAt: '2026-11-30' },
      { ...base, id: 'over', name: '지남', lastReplacedAt: '2026-10-01' },
      { ...base, id: 'soon', name: '곧', lastReplacedAt: '2026-11-05' },
    ]
    expect(sortByUrgency(items, '2026-12-01').map((s) => s.item.id)).toEqual(['over', 'soon', 'late'])
  })

  it('구매 필요: 여분 0 이고 14일 안이거나 지난 품목', () => {
    const today = '2026-12-01'
    expect(needsPurchase({ ...base, spareCount: 0, lastReplacedAt: '2026-11-15' }, today)).toBe(true) // D-14
    expect(needsPurchase({ ...base, spareCount: 0, lastReplacedAt: '2026-11-16' }, today)).toBe(false) // D-15
    expect(needsPurchase({ ...base, spareCount: 0, lastReplacedAt: '2026-10-01' }, today)).toBe(true) // 지남
    expect(needsPurchase({ ...base, spareCount: 1, lastReplacedAt: '2026-10-01' }, today)).toBe(false)
  })
})

describe('items', () => {
  it('교체 완료는 오늘로 바꾸고 이전 날짜를 기록하고 여분을 1 줄인다', () => {
    const next = markReplaced(base, '2026-12-01')
    expect(next).toMatchObject({ lastReplacedAt: '2026-12-01', history: ['2026-11-01'], spareCount: 1 })
    expect(markReplaced({ ...base, spareCount: 0 }, '2026-12-01').spareCount).toBe(0)
  })

  it('재고 반영은 같은 품목을 합쳐 더한다', () => {
    const items = [base, { ...base, id: 'b', name: '필터', spareCount: 0 }]
    const result = applyStock(items, [
      { itemId: 'a', matchedName: '칫솔모 4입', addedQuantity: 4 },
      { itemId: 'a', matchedName: '칫솔모 2입', addedQuantity: 2 },
      { itemId: 'b', matchedName: '필터', addedQuantity: 0 },
      { itemId: 'zzz', matchedName: '없는 품목', addedQuantity: 3 },
    ])
    expect(result.items.map((i) => i.spareCount)).toEqual([8, 0])
    expect(result).toMatchObject({ changed: 1, total: 6 })
  })

  it('저장된 값을 고쳐 읽고 이름 없는 항목은 버린다', () => {
    const item = normalizeItem({ name: '  필터 ', cycleDays: '45', spareCount: -3, history: ['2026-01-02', 'x'] }, '2026-12-01')
    expect(item).toMatchObject({
      name: '필터',
      category: '기타',
      cycleDays: 45,
      spareCount: 0,
      lastReplacedAt: '2026-12-01',
      history: ['2026-01-02'],
    })
    expect(item?.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(normalizeItems([{ name: '' }, null, base, { ...base }])).toHaveLength(2)
    expect(normalizeItems('nope')).toEqual([])
  })
})

describe('backup', () => {
  it('내보낸 파일을 다시 읽는다', () => {
    const text = JSON.stringify(buildBackup([base]))
    expect(parseBackup(text)).toEqual([base])
    expect(parseBackup(JSON.stringify([base]))).toEqual([base])
  })

  it('형식이 다르면 알기 쉬운 메시지를 낸다', () => {
    expect(() => parseBackup('{')).toThrow('JSON 파일이 아니에요.')
    expect(() => parseBackup('{"foo":1}')).toThrow('백업 파일이 아니에요')
    expect(() => parseBackup('[{"x":1}]')).toThrow('읽을 수 있는 소모품이 없어요')
  })
})

describe('gemini', () => {
  const ids = new Set(['a', 'b'])
  const wrap = (text: string) => ({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] })

  it('프롬프트에 등록 목록과 수량 규칙을 넣는다', () => {
    const prompt = buildPrompt([{ id: 'a', name: '오랄비 칫솔모' }])
    expect(prompt).toContain('itemId: "a", name: "오랄비 칫솔모"')
    expect(prompt).toContain('× 주문 수량')
  })

  it('등록된 itemId 와 1 이상 수량만 남기고 합친다', () => {
    const data = wrap(
      JSON.stringify([
        { itemId: 'a', matchedName: '칫솔모 4입', addedQuantity: 8 },
        { itemId: 'a', matchedName: '칫솔모 리필', addedQuantity: 2 },
        { itemId: 'b', matchedName: '필터', addedQuantity: 0 },
        { itemId: 'x', matchedName: '모르는 것', addedQuantity: 3 },
      ]),
    )
    expect(parseGeminiResponse(data, ids)).toEqual([
      { itemId: 'a', matchedName: '칫솔모 4입 + 칫솔모 리필', addedQuantity: 10 },
    ])
  })

  it('코드 블록으로 감싼 답과 생각 part 를 처리한다', () => {
    const data = {
      candidates: [
        {
          content: {
            parts: [
              { text: '생각 중', thought: true },
              { text: '```json\n[{"itemId":"b","matchedName":"브리타","addedQuantity":"3"}]\n```' },
            ],
          },
        },
      ],
    }
    expect(parseGeminiResponse(data, ids)).toEqual([{ itemId: 'b', matchedName: '브리타', addedQuantity: 3 }])
  })

  it('빈 답, 막힌 답, 깨진 답은 GeminiError', () => {
    expect(parseGeminiResponse(wrap('[]'), ids)).toEqual([])
    expect(() => parseGeminiResponse({ promptFeedback: { blockReason: 'SAFETY' } }, ids)).toThrow(GeminiError)
    expect(() => parseGeminiResponse(wrap('not json'), ids)).toThrow('읽지 못했어요')
    expect(() => parseGeminiResponse({}, ids)).toThrow('비어 있어요')
  })
})

describe('기타', () => {
  it('쿠팡 검색 주소', () => {
    expect(coupangSearchUrl(' 브리타 필터 ')).toBe('https://www.coupang.com/np/search?q=%EB%B8%8C%EB%A6%AC%ED%83%80%20%ED%95%84%ED%84%B0')
  })

  it('을/를', () => {
    expect(withObjectParticle('칫솔모')).toBe('칫솔모를')
    expect(withObjectParticle('필터 6입')).toBe('필터 6입을')
    expect(withObjectParticle('Brita')).toBe('Brita을(를)')
  })
})

describe('API Key', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const stubFetch = (status: number, body: unknown) => {
    vi.stubGlobal('window', globalThis)
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }))
    vi.stubGlobal('fetch', fetchMock)
    return fetchMock
  }

  it('붙여 넣은 키의 공백과 줄바꿈을 뺀다', () => {
    expect(normalizeApiKey('  AIza abc\n123 ')).toBe('AIzaabc123')
  })

  it('맞는 키면 모델 정보를 header 로 한 번 읽고 끝난다', async () => {
    const fetchMock = stubFetch(200, { name: 'models/gemini-2.5-flash' })
    await expect(verifyApiKey('AIzaGood', 'gemini-2.5-flash')).resolves.toBeUndefined()
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash')
    expect(url).not.toContain('AIza')
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('AIzaGood')
  })

  it('틀린 키는 auth, 한도 초과는 quota', async () => {
    stubFetch(400, { error: { code: 400, message: 'API key not valid. Please pass a valid API key.' } })
    await expect(verifyApiKey('AIzaBad')).rejects.toMatchObject({ kind: 'auth' })
    stubFetch(400, { error: { code: 400, message: 'API key expired. Please renew the API key.' } })
    await expect(verifyApiKey('AIzaOld')).rejects.toMatchObject({ kind: 'auth' })
    stubFetch(429, { error: { code: 429, message: 'Resource exhausted' } })
    await expect(verifyApiKey('AIzaBusy')).rejects.toMatchObject({ kind: 'quota' })
  })

  it('새 키에 막힌 모델은 model 오류와 Google 이 알려 준 모델', async () => {
    const message =
      'This model models/gemini-2.5-flash is no longer available to new users. Please update your code to use models/gemini-3.6-flash.'
    stubFetch(404, { error: { code: 404, message, status: 'NOT_FOUND' } })
    const error = await verifyApiKey('AIzaGood', 'gemini-2.5-flash').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(GeminiError)
    expect(error).toMatchObject({ kind: 'model', suggestedModel: 'gemini-3.6-flash', detail: message })
    stubFetch(404, { error: { code: 404, message: 'models/foo is not found for API version v1beta. Use the Interactions API.' } })
    await expect(verifyApiKey('AIzaGood', 'foo')).rejects.toMatchObject({ kind: 'model', suggestedModel: undefined })
  })
})

describe('Gemini 요청', () => {
  it('기본 모델은 최신 Flash 별칭, temperature 는 보내지 않는다', () => {
    expect(DEFAULT_GEMINI_MODEL).toBe('gemini-flash-latest')
    const body = buildRequestBody({ images: [{ base64: 'AA', mimeType: 'image/png' }], items: [{ id: 'a', name: '칫솔모' }] })
    expect(body.generationConfig).not.toHaveProperty('temperature')
    expect(body.generationConfig.responseMimeType).toBe('application/json')
  })
})

describe('사진 여러 장', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  const ok = (text: string) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 })
  const fail = (status: number, message: string) => new Response(JSON.stringify({ error: { code: status, message } }), { status })
  const BUSY = 'This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.'
  const input = {
    apiKey: 'AIzaGood',
    model: 'gemini-flash-latest',
    images: [
      { base64: 'AA', mimeType: 'image/png' },
      { base64: 'BB', mimeType: 'image/jpeg' },
    ],
    items: [{ id: 'a', name: '칫솔모' }],
  }
  const run = async (responses: Response[]) => {
    vi.stubGlobal('window', globalThis)
    vi.useFakeTimers()
    const urls: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        urls.push(url.replace('https://generativelanguage.googleapis.com/v1beta/models/', ''))
        return responses.shift() ?? fail(500, 'no more')
      }),
    )
    const statuses: string[] = []
    const promise = extractPurchases({ ...input, onStatus: (text) => statuses.push(text) })
    const settled = promise.then(
      (value) => ({ value }),
      (error: unknown) => ({ error }),
    )
    await vi.runAllTimersAsync()
    return { ...(await settled), urls, statuses }
  }

  it('여러 장은 번호를 붙여 한 요청에 담고, 겹친 주문 줄은 한 번만 세라고 적는다', () => {
    const body = buildRequestBody(input)
    const parts = body.contents[0].parts as Record<string, unknown>[]
    expect(parts.map((part) => ('text' in part ? String(part.text).slice(0, 8) : 'image'))).toEqual([
      '[이미지 1]',
      'image',
      '[이미지 2]',
      'image',
      '너는 쇼핑몰 주',
    ])
    expect(buildPrompt(input.items, 2)).toContain('이미지는 모두 2장')
    expect(buildPrompt(input.items, 1)).not.toContain('이미지는 모두')
  })

  it('추론 양은 낮게, Gemini 2.x 에는 넣지 않는다', () => {
    expect(thinkingConfigFor('gemini-flash-latest')).toEqual({ thinkingLevel: 'low' })
    expect(thinkingConfigFor('gemini-3.5-flash')).toEqual({ thinkingLevel: 'low' })
    expect(thinkingConfigFor('gemini-2.5-flash')).toBeUndefined()
    const body = buildRequestBody(input, thinkingConfigFor('gemini-3.5-flash'))
    expect(body.generationConfig).toMatchObject({ thinkingConfig: { thinkingLevel: 'low' } })
  })

  it('추론 양 설정을 받지 않으면 빼고 다시 보낸다', async () => {
    const result = await run([fail(400, 'Unknown name "thinkingLevel"'), ok('[]')])
    expect(result.urls).toEqual(['gemini-flash-latest:generateContent', 'gemini-flash-latest:generateContent'])
    expect(result).toMatchObject({ value: { model: 'gemini-flash-latest' } })
  })

  it('장 수가 늘면 한 장에 쓸 크기를 나눈다', () => {
    expect(perImageBudget(1)).toBe(1.2 * 1024 * 1024)
    expect(perImageBudget(10)).toBe(Math.floor((12 * 1024 * 1024) / 10))
  })

  it('붐비면 같은 모델로 다시 보낸다', async () => {
    const result = await run([fail(503, BUSY), ok('[{"itemId":"a","matchedName":"칫솔모 4입","addedQuantity":4}]')])
    expect(result.urls).toEqual(['gemini-flash-latest:generateContent', 'gemini-flash-latest:generateContent'])
    expect(result).toMatchObject({ value: { model: 'gemini-flash-latest', matches: [{ itemId: 'a', addedQuantity: 4 }] } })
    expect(result.statuses[0]).toContain('다시 보내는 중')
  })

  it('계속 붐비면 다른 모델로 넘어간다', async () => {
    const result = await run([fail(503, BUSY), fail(503, BUSY), fail(503, BUSY), ok('[]')])
    expect(result.urls.at(-1)).toBe('gemini-3.5-flash:generateContent')
    expect(result).toMatchObject({ value: { model: 'gemini-3.5-flash', matches: [] } })
  })

  it('모두 실패하면 처음 모델의 오류, 키 오류는 넘어가지 않는다', async () => {
    const busy = await run(Array.from({ length: 9 }, () => fail(503, BUSY)))
    expect(busy.urls).toHaveLength(9)
    expect(busy).toMatchObject({ error: { kind: 'server', detail: BUSY } })
    const auth = await run([fail(400, 'API key not valid. Please pass a valid API key.')])
    expect(auth.urls).toHaveLength(1)
    expect(auth).toMatchObject({ error: { kind: 'auth' } })
  })
})

describe('Gemini 앱 결과 붙여넣기', () => {
  const items = [
    { id: 'u-brita', name: '브리타 정수기 필터' },
    { id: 'u-razor', name: '질레트 면도날' },
    { id: 'u-oralb', name: '오랄비 칫솔모' },
  ]

  it('프롬프트에 번호 붙인 목록, 사진 수 확인 규칙, 객체 답 형식이 들어간다', () => {
    const prompt = buildAppPrompt(items)
    expect(prompt).toContain('1. 브리타 정수기 필터\n2. 질레트 면도날\n3. 오랄비 칫솔모')
    expect(prompt).toContain('사진이 없으면 photos 를 0 으로')
    expect(prompt).toContain('"photos":2')
    expect(prompt).toContain('"found":[{"no":1')
    expect(prompt).toContain('"others":[')
    expect(prompt).not.toContain('u-brita')
  })

  it('옛 배열 답: 앞뒤 설명과 코드 블록이 붙어도 읽고, 이름이 맞으면 이름으로 찾는다', () => {
    const answer = [
      '주문내역에서 찾은 결과예요.',
      '```json',
      '[{"no": 9, "name": "질레트 면도날", "matchedName": "질레트 퓨전 8입", "addedQuantity": 8},',
      ' {"no": 1, "name": "브리타 필터", "matchedName": "브리타 막스트라 6입", "addedQuantity": "6"},',
      ' {"no": 2, "name": "질레트 면도날", "matchedName": "질레트 4입", "addedQuantity": 4},',
      ' {"no": 3, "name": "오랄비 칫솔모", "matchedName": "취소된 주문", "addedQuantity": 0}]',
      '```',
      '도움이 되었길 바라요.',
    ].join('\n')
    expect(parseAppAnswer(answer, items, null)).toEqual({
      photos: null,
      matches: [
        { itemId: 'u-razor', matchedName: '질레트 퓨전 8입 + 질레트 4입', addedQuantity: 12 },
        { itemId: 'u-brita', matchedName: '브리타 막스트라 6입', addedQuantity: 6 },
      ],
      others: [],
    })
  })

  it('객체 답: found 는 소모품으로, others 는 고를 상품으로 나눈다', () => {
    const answer = [
      '```json',
      JSON.stringify({
        photos: 2,
        found: [
          { no: 3, name: '오랄비 칫솔모', matchedName: '오랄비 칫솔모 4입 x 2', addedQuantity: 8 },
          { no: 7, name: '없는 소모품', matchedName: '다이슨 필터', addedQuantity: 1 },
        ],
        others: [
          { matchedName: '삼다수 2L 12개', quantity: 12 },
          { matchedName: '', quantity: 3 },
          { matchedName: '취소된 상품', quantity: 0 },
        ],
      }),
      '```',
    ].join('\n')
    expect(parseAppAnswer(answer, items, null)).toEqual({
      photos: 2,
      matches: [{ itemId: 'u-oralb', matchedName: '오랄비 칫솔모 4입 x 2', addedQuantity: 8 }],
      others: [
        { matchedName: '다이슨 필터', quantity: 1 },
        { matchedName: '삼다수 2L 12개', quantity: 12 },
      ],
    })
  })

  it('객체 답의 앞뒤에 설명이 붙어도 읽고, 사진이 없으면 photos 0', () => {
    const answer = '사진이 첨부되지 않았어요.\n{"photos": 0, "found": [], "others": []}\n사진을 넣어 주세요.'
    expect(parseAppAnswer(answer, items, null)).toEqual({ photos: 0, matches: [], others: [] })
  })

  it('이름이 다르면 프롬프트를 복사한 때의 번호 순서로 찾는다', () => {
    const answer = '[{"no": 1, "name": "?", "matchedName": "칫솔모 4입", "addedQuantity": 4}]'
    expect(parseAppAnswer(answer, items, ['u-oralb', 'u-brita', 'u-razor']).matches[0].itemId).toBe('u-oralb')
    expect(parseAppAnswer(answer, items, null).matches[0].itemId).toBe('u-brita')
    expect(parseAppAnswer(answer, items, ['u-deleted'])).toEqual({
      photos: null,
      matches: [],
      others: [{ matchedName: '칫솔모 4입', quantity: 4 }],
    })
  })

  it('JSON 이 없으면 Error', () => {
    expect(() => parseAppAnswer('맞는 상품을 찾지 못했어요', items, null)).toThrow('결과를 읽지 못했어요')
  })

  it('아무것도 못 찾은 답은 사진이 안 붙은 경우와 못 읽은 경우를 다른 글로 알린다', () => {
    expect(emptyAnswerMessage(0)).toContain('사진을 받지 못했어요')
    expect(emptyAnswerMessage(null)).toContain('사진이 붙어 있었는지')
    expect(emptyAnswerMessage(2)).toContain('사진 2장에서')
  })

  it('보낸 뒤 30분 안이고 붙여 넣기 전이면 돌아왔을 때 다시 연다', () => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    })
    expect(hasPendingAppSession()).toBe(false)
    saveAppPromptSnapshot(items)
    expect(hasPendingAppSession()).toBe(true)
    expect(hasPendingAppSession(Date.now() + APP_SESSION_MAX_AGE_MS + 1)).toBe(false)
    finishAppSession()
    expect(hasPendingAppSession()).toBe(false)
    expect(loadAppPromptSnapshot()).toEqual(['u-brita', 'u-razor', 'u-oralb'])
    vi.unstubAllGlobals()
  })
})
