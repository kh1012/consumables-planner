import { ChevronDown, CircleAlert, KeyRound, LoaderCircle, Plus, RefreshCw, Settings, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { newId } from '../lib/id'
import { prepareImage } from '../lib/image'
import { MAX_SPARE } from '../lib/items'
import { DEFAULT_GEMINI_MODEL, extractPurchases, GeminiError, type GeminiErrorKind } from '../services/gemini'
import type { ConsumableItem, StockMatch } from '../types'
import { Button } from './Button'
import { Sheet } from './Sheet'
import { Stepper } from './Stepper'

interface Row {
  key: string
  itemId: string
  matchedName: string
  quantity: number
}

type Phase =
  | { step: 'loading' }
  | { step: 'review'; rows: Row[] }
  | { step: 'error'; message: string; kind?: GeminiErrorKind; detail?: string; suggestedModel?: string }

export interface ImportSheetProps {
  open: boolean
  file: File | null
  items: ConsumableItem[]
  apiKey: string
  model: string
  onApply: (matches: StockMatch[]) => void
  onOpenSettings: () => void
  /** 키가 틀렸을 때 새 키를 넣는 시트를 연다 */
  onFixKey: () => void
  /** 모델 오류일 때 다른 모델로 바꾼다 */
  onChangeModel: (model: string) => void
  onClose: () => void
}

function useObjectUrl(file: File | null): string | null {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url)
  }, [url])
  return url
}

/** 주문 내역 캡처를 Gemini 로 읽고, 결과를 고친 뒤 여분 재고에 더한다 */
export function ImportSheet({
  open,
  file,
  items,
  apiKey,
  model,
  onApply,
  onOpenSettings,
  onFixKey,
  onChangeModel,
  onClose,
}: ImportSheetProps) {
  const [phase, setPhase] = useState<Phase>({ step: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const previewUrl = useObjectUrl(file)
  const itemMap = useMemo(() => new Map(items.map((item) => [item.id, item])), [items])

  // 분석 중에 목록 · 키가 바뀌어도 다시 부르지 않게 최신 값을 ref 로 읽는다
  const latest = useRef({ items, apiKey, model })
  useEffect(() => {
    latest.current = { items, apiKey, model }
  }, [items, apiKey, model])

  useEffect(() => {
    if (!file) return
    const controller = new AbortController()
    ;(async () => {
      try {
        const { items: currentItems, apiKey: key, model: modelName } = latest.current
        const image = await prepareImage(file)
        const matches = await extractPurchases({
          apiKey: key,
          model: modelName,
          image,
          items: currentItems.map(({ id, name }) => ({ id, name })),
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setPhase({
          step: 'review',
          rows: matches.map((match) => ({
            key: newId(),
            itemId: match.itemId,
            matchedName: match.matchedName,
            quantity: Math.min(MAX_SPARE, match.addedQuantity),
          })),
        })
      } catch (error) {
        if (controller.signal.aborted) return
        setPhase({
          step: 'error',
          message: error instanceof Error ? error.message : '알 수 없는 오류가 났어요.',
          kind: error instanceof GeminiError ? error.kind : undefined,
          detail: error instanceof GeminiError ? error.detail : undefined,
          suggestedModel: error instanceof GeminiError ? error.suggestedModel : undefined,
        })
      }
    })()
    return () => controller.abort()
  }, [file, attempt])

  const rows = phase.step === 'review' ? phase.rows : []
  const setRows = (update: (rows: Row[]) => Row[]) =>
    setPhase((prev) => (prev.step === 'review' ? { step: 'review', rows: update(prev.rows) } : prev))

  const addRow = () => {
    const used = new Set(rows.map((row) => row.itemId))
    const first = items.find((item) => !used.has(item.id)) ?? items[0]
    if (!first) return
    setRows((prev) => [...prev, { key: newId(), itemId: first.id, matchedName: '', quantity: 1 }])
  }

  const apply = () => {
    onApply(rows.map((row) => ({ itemId: row.itemId, matchedName: row.matchedName, addedQuantity: row.quantity })))
  }

  const thumb = previewUrl ? (
    <img src={previewUrl} alt="올린 주문 내역 캡처" className="size-14 shrink-0 rounded-xl bg-fill object-cover object-top" />
  ) : null

  let footer = null
  if (phase.step === 'loading') {
    footer = (
      <Button size="lg" block variant="secondary" onClick={onClose}>
        취소
      </Button>
    )
  } else if (phase.step === 'review') {
    footer = (
      <Button size="lg" block disabled={rows.length === 0} onClick={apply}>
        재고 반영{rows.length > 0 ? ` (${rows.length}개 품목)` : ''}
      </Button>
    )
  } else if (phase.kind === 'auth') {
    // 같은 키로 다시 해도 같은 오류라 새 키 넣기만 둔다
    footer = (
      <Button size="lg" block onClick={onFixKey}>
        <KeyRound size={18} />
        API Key 다시 넣기
      </Button>
    )
  } else if (phase.kind === 'model') {
    // Google 이 알려 준 모델, 없으면 기본 모델로 바꿔 같은 캡처를 다시 분석한다
    const fallback = phase.suggestedModel ?? DEFAULT_GEMINI_MODEL
    footer = (
      <div className="flex flex-col gap-2">
        {fallback !== model.trim() && (
          <Button
            size="lg"
            block
            onClick={() => {
              onChangeModel(fallback)
              setPhase({ step: 'loading' })
              setAttempt((n) => n + 1)
            }}
          >
            <RefreshCw size={18} />
            {fallback} 로 다시 분석
          </Button>
        )}
        <Button size="lg" block variant={fallback !== model.trim() ? 'secondary' : 'primary'} onClick={onOpenSettings}>
          <Settings size={18} />
          설정에서 모델 바꾸기
        </Button>
      </div>
    )
  } else {
    footer = (
      <Button
        size="lg"
        block
        onClick={() => {
          setPhase({ step: 'loading' })
          setAttempt((n) => n + 1)
        }}
      >
        다시 시도
      </Button>
    )
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="주문내역으로 입고"
      description={phase.step === 'review' ? '수량을 확인하고 고친 뒤 반영하세요.' : undefined}
      footer={footer}
    >
      {phase.step === 'loading' && (
        <div className="flex flex-col items-center pt-4 pb-6 text-center">
          <div className="relative">
            {previewUrl && (
              <img src={previewUrl} alt="" className="h-44 w-32 rounded-2xl bg-fill object-cover object-top" />
            )}
            <div className="absolute inset-0 grid place-items-center rounded-2xl bg-black/35">
              <LoaderCircle size={30} className="animate-spin text-white" />
            </div>
          </div>
          <p className="mt-5 text-[17px] font-semibold">주문내역을 읽고 있어요</p>
          <p className="mt-1 text-[14px] text-ink-3">보통 5 ~ 20초 걸려요.</p>
        </div>
      )}

      {phase.step === 'error' && (
        <div className="flex flex-col items-center pt-4 pb-4 text-center">
          <div className="grid size-12 place-items-center rounded-full bg-bad-soft text-bad-ink">
            <CircleAlert size={24} />
          </div>
          <p className="mt-4 text-[17px] font-semibold">분석하지 못했어요</p>
          <p className="mt-1 max-w-[300px] text-[15px] leading-[22px] text-ink-2">{phase.message}</p>
          {phase.detail && (
            <p className="mt-3 w-full rounded-xl bg-fill px-3 py-2.5 text-left text-[12px] leading-[17px] [overflow-wrap:anywhere] text-ink-3">
              Google 응답: {phase.detail}
            </p>
          )}
        </div>
      )}

      {phase.step === 'review' && (
        <div className="pt-1">
          <div className="flex items-center gap-3 rounded-2xl bg-fill p-2.5">
            {thumb}
            <div className="min-w-0">
              <p className="text-[15px] font-semibold">
                {rows.length > 0 ? `${rows.length}개 품목을 찾았어요` : '맞는 품목이 없어요'}
              </p>
              <p className="mt-0.5 text-[13px] leading-[18px] text-ink-3">
                {rows.length > 0 ? '묶음 수 × 주문 수량으로 계산했어요.' : '등록한 소모품과 같은 상품을 찾지 못했어요. 직접 추가할 수 있어요.'}
              </p>
            </div>
          </div>

          <ul className="mt-3 flex flex-col gap-2.5">
            {rows.map((row) => {
              const item = itemMap.get(row.itemId)
              const current = item?.spareCount ?? 0
              return (
                <li key={row.key} className="rounded-2xl border border-line p-3.5">
                  {row.matchedName && (
                    <p className="mb-2 line-clamp-2 text-[13px] leading-[18px] text-ink-3">캡처: {row.matchedName}</p>
                  )}
                  <div className="flex items-center gap-2">
                    <div className="relative min-w-0 flex-1">
                      <select
                        value={row.itemId}
                        aria-label="더할 소모품"
                        onChange={(event) =>
                          setRows((prev) =>
                            prev.map((r) => (r.key === row.key ? { ...r, itemId: event.target.value } : r)),
                          )
                        }
                        className="field h-10 appearance-none truncate pr-9 font-semibold"
                      >
                        {items.map((option) => (
                          <option key={option.id} value={option.id}>
                            {option.name}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        size={18}
                        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-3"
                      />
                    </div>
                    <button
                      type="button"
                      aria-label="이 항목 빼기"
                      onClick={() => setRows((prev) => prev.filter((r) => r.key !== row.key))}
                      className="pressable grid size-10 shrink-0 place-items-center rounded-xl text-ink-3"
                    >
                      <X size={19} />
                    </button>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <p className="text-[14px] text-ink-2">
                      여분 <span className="tabular-nums">{current}</span> →{' '}
                      <span className="font-bold text-ink tabular-nums">{Math.min(MAX_SPARE, current + row.quantity)}</span>개
                    </p>
                    <Stepper
                      value={row.quantity}
                      min={1}
                      max={MAX_SPARE}
                      label="더할 수량"
                      onChange={(quantity) =>
                        setRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, quantity } : r)))
                      }
                    />
                  </div>
                </li>
              )
            })}
          </ul>

          <Button variant="secondary" block className="mt-3" onClick={addRow} disabled={items.length === 0}>
            <Plus size={18} />
            항목 직접 추가
          </Button>
        </div>
      )}
    </Sheet>
  )
}
