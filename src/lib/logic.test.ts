import { describe, expect, it, vi } from 'vitest'
import {
  APP_SESSION_MAX_AGE_MS,
  buildAppPrompt,
  emptyAnswerMessage,
  finishAppSession,
  hasPendingAppSession,
  loadAppPromptSnapshot,
  parseAppAnswer,
  saveAppPromptSnapshot,
} from './appPrompt'
import { removeLegacyStorage } from './storageKeys'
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


describe('Gemini 앱 결과 붙여넣기', () => {
  const items = [
    { id: 'u-brita', name: '브리타 정수기 필터', category: '주방' },
    { id: 'u-razor', name: '질레트 면도날', category: '욕실' },
    { id: 'u-oralb', name: '칫솔모', category: '욕실' },
  ]

  it('프롬프트에 번호, 이름, 분류를 붙인 목록과 분류 목록, 새 소모품 답 형식이 들어간다', () => {
    const prompt = buildAppPrompt(items)
    expect(prompt).toContain('1. 브리타 정수기 필터 (주방)\n2. 질레트 면도날 (욕실)\n3. 칫솔모 (욕실)')
    expect(prompt).toContain('[분류]\n욕실, 주방, 생활, 기타')
    expect(prompt).toContain('사진이 없으면 photos 를 0 으로')
    expect(prompt).toContain('"found":[{"no":1')
    expect(prompt).toContain('"new":[{"name":"OO 치약","category":"욕실","cycleDays":45')
    expect(prompt).not.toContain('u-brita')
  })

  it('등록한 소모품이 없어도 프롬프트를 만들고 예시의 found 는 비운다', () => {
    const prompt = buildAppPrompt([])
    expect(prompt).toContain('[등록한 소모품]\n(아직 없음)')
    expect(prompt).toContain('"found":[]')
  })

  it('found 는 등록한 소모품에 더하고 new 는 분류와 주기를 붙여 새 소모품으로 돌려준다', () => {
    const answer = [
      '```json',
      JSON.stringify({
        photos: 1,
        found: [{ no: 3, name: '칫솔모', matchedName: '오랄비 칫솔모 4입 x 2', addedQuantity: 8 }],
        new: [
          { name: '센소다인 치약', category: '욕실', cycleDays: 45, matchedName: '센소다인 컴플리트 프로텍션 플러스 치약, 100g, 3개', quantity: 3 },
          { name: '센소다인 치약', category: '욕실', cycleDays: 45, matchedName: '센소다인 치약 1개', quantity: 1 },
          { name: '키친타월', category: '부엌', cycleDays: 0, matchedName: '키친타월 6롤', quantity: 6 },
          { name: '취소된 상품', category: '생활', matchedName: '취소', quantity: 0 },
        ],
      }),
      '```',
    ].join('\n')
    expect(parseAppAnswer(answer, items, null)).toEqual({
      photos: 1,
      matches: [{ itemId: 'u-oralb', matchedName: '오랄비 칫솔모 4입 x 2', addedQuantity: 8 }],
      newItems: [
        {
          name: '센소다인 치약',
          category: '욕실',
          cycleDays: 45,
          matchedName: '센소다인 컴플리트 프로텍션 플러스 치약, 100g, 3개 + 센소다인 치약 1개',
          quantity: 4,
        },
        { name: '키친타월', category: '기타', cycleDays: 30, matchedName: '키친타월 6롤', quantity: 6 },
      ],
    })
  })

  it('new 인데 이름이 등록한 소모품과 같으면 그 소모품에 더한다', () => {
    const answer = '{"photos":1,"found":[],"new":[{"name":"칫 솔 모","category":"욕실","cycleDays":90,"matchedName":"칫솔모 2입","quantity":2}]}'
    expect(parseAppAnswer(answer, items, null)).toMatchObject({
      matches: [{ itemId: 'u-oralb', addedQuantity: 2 }],
      newItems: [],
    })
  })

  it('found 의 이름이 조금 다르면 번호, 그다음 이름이 서로 들어 있는 소모품으로 찾고, 못 찾으면 새 소모품(기타)', () => {
    const byNo = '[{"no": 1, "name": "?", "matchedName": "칫솔모 4입", "addedQuantity": 4}]'
    expect(parseAppAnswer(byNo, items, ['u-oralb', 'u-brita', 'u-razor']).matches[0].itemId).toBe('u-oralb')
    expect(parseAppAnswer(byNo, items, null).matches[0].itemId).toBe('u-brita')
    const byLooseName = '{"photos":1,"found":[{"no":9,"name":"오랄비 칫솔모","matchedName":"오랄비 4입","addedQuantity":4}]}'
    expect(parseAppAnswer(byLooseName, items, null).matches[0].itemId).toBe('u-oralb')
    const unknown = '{"photos":1,"found":[{"no":9,"name":"다이슨 필터","matchedName":"다이슨 V12 필터","addedQuantity":1}]}'
    expect(parseAppAnswer(unknown, items, null)).toMatchObject({
      matches: [],
      newItems: [{ name: '다이슨 필터', category: '기타', cycleDays: 30, quantity: 1 }],
    })
  })

  it('0.7.1 의 others 답과 앞뒤 설명이 붙은 답도 읽는다', () => {
    const answer = '찾은 결과예요.\n{"photos": 2, "found": [], "others": [{"matchedName": "삼다수 2L 12개", "quantity": 12}]}\n도움이 되었길.'
    expect(parseAppAnswer(answer, items, null)).toEqual({
      photos: 2,
      matches: [],
      newItems: [{ name: '삼다수 2L 12개', category: '기타', cycleDays: 30, matchedName: '삼다수 2L 12개', quantity: 12 }],
    })
    expect(parseAppAnswer('{"photos": 0, "found": [], "new": []}', items, null)).toEqual({ photos: 0, matches: [], newItems: [] })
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

describe('API Key 방식 정리', () => {
  it('시작할 때 남아 있던 API Key 와 모델 값을 지운다', () => {
    const store = new Map<string, string>([
      ['consumables_api_key', 'AIza-test'],
      ['consumables_gemini_model', 'gemini-flash-latest'],
      ['consumables_items', '[]'],
    ])
    vi.stubGlobal('localStorage', { removeItem: (key: string) => void store.delete(key) })
    removeLegacyStorage()
    expect([...store.keys()]).toEqual(['consumables_items'])
    vi.unstubAllGlobals()
  })
})
