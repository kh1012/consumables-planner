import { Check, ChevronDown, ClipboardPaste, Copy, ImagePlus, LoaderCircle, Send } from 'lucide-react'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import {
  type AppAnswer,
  type AppOther,
  buildAppPrompt,
  emptyAnswerMessage,
  GEMINI_APP_URL,
  loadAppPromptSnapshot,
  parseAppAnswer,
  saveAppPromptSnapshot,
} from '../lib/appPrompt'
import { MAX_IMAGES, toPngBlob } from '../lib/image'
import { mergeMatchRows } from '../services/gemini'
import type { ConsumableItem, StockMatch } from '../types'
import { Button } from './Button'
import { Sheet } from './Sheet'
import { useToast } from './toast-context'

export interface GeminiAppSheetProps {
  open: boolean
  items: ConsumableItem[]
  /** Gemini 로 보낸 뒤 돌아와 다시 연 창이면 true: 붙여넣기 단계부터 보여 준다 */
  returning?: boolean
  onClose: () => void
  /** 읽은 결과. 받는 쪽에서 확인 없이 바로 재고에 더한다 */
  onResult: (matches: StockMatch[]) => void
}

function canReadClipboard(): boolean {
  return typeof navigator.clipboard?.readText === 'function'
}

function canShareFiles(files: File[]): boolean {
  if (files.length === 0 || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return false
  try {
    return navigator.canShare({ files })
  } catch {
    return false
  }
}

function canCopyImages(): boolean {
  return typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard?.write === 'function'
}

interface ReviewOther extends AppOther {
  key: number
  /** 더할 소모품. 빈 글이면 더하지 않음 */
  itemId: string
}

interface Review {
  matches: StockMatch[]
  others: ReviewOther[]
}

function useObjectUrls(files: File[]): string[] {
  const urls = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files])
  useEffect(() => () => urls.forEach((url) => URL.revokeObjectURL(url)), [urls])
  return urls
}

/**
 * Gemini 앱으로 읽기: 사진을 고르고 프롬프트와 함께 Gemini 에 보낸 뒤,
 * 돌아와 답을 붙여 넣으면 바로 재고에 더한다. 목록과 맞추지 못한 상품이 있으면 더할 소모품을 고르게 한다. 웹앱은 Gemini 앱에 보내기를 대신 누르거나 답을 받아 올 수 없어
 * 보내기와 답 복사는 사용자가 한다.
 */
export function GeminiAppSheet({ open, items, returning = false, onClose, onResult }: GeminiAppSheetProps) {
  const toast = useToast()
  const [files, setFiles] = useState<File[]>([])
  const [sent, setSent] = useState(returning)
  const [copied, setCopied] = useState(false)
  const [showPrompt, setShowPrompt] = useState(false)
  const [manual, setManual] = useState(!canReadClipboard())
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [review, setReview] = useState<Review | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const urls = useObjectUrls(files)
  const prompt = buildAppPrompt(items)
  const shareable = canShareFiles(files)
  const copyable = files.length > 0 && canCopyImages()
  // 클립보드에 넣을 PNG 는 사진을 고를 때 미리 만든다. 누른 순간 바로 복사하고 Gemini 를 열어야 해서
  const [pngs, setPngs] = useState<Blob[] | null>(null)
  const started = useRef(false)

  // 보내기를 누른 뒤 이 앱이 가려지면(Gemini 로 넘어가면) 보낸 것으로 본다
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden' && started.current) setSent(true)
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  const pickFiles = (picked: File[]) => {
    if (picked.length === 0) return
    if (picked.length > MAX_IMAGES) toast({ message: `사진은 한 번에 ${MAX_IMAGES}장까지 보낼 수 있어요. 앞의 ${MAX_IMAGES}장만 골랐어요.` })
    const chosen = picked.slice(0, MAX_IMAGES)
    setFiles(chosen)
    setError('')
    setPngs(null)
    if (canCopyImages()) {
      Promise.all(chosen.map((file) => toPngBlob(file))).then(setPngs, () => setPngs([]))
    }
  }

  /** 사진과 프롬프트를 클립보드에 함께 넣고 Gemini 를 연다. Gemini 입력 칸에 한 번 붙여 넣으면 둘 다 들어가는지 보는 방법 */
  const copyAllAndOpen = () => {
    if (!pngs || pngs.length === 0) return
    saveAppPromptSnapshot(items)
    started.current = true
    setError('')
    const clipboardItems = [
      ...pngs.map((png) => new ClipboardItem({ 'image/png': png })),
      new ClipboardItem({ 'text/plain': new Blob([prompt], { type: 'text/plain' }) }),
    ]
    navigator.clipboard.write(clipboardItems).then(
      () => setCopied(true),
      () =>
        setError(
          '이 기기에서는 사진과 글을 함께 복사하지 못했어요. 공유 창으로 보내거나, 프롬프트만 복사하고 Gemini 에서 사진을 첨부해 주세요.',
        ),
    )
    setSent(true)
    window.open(GEMINI_APP_URL, '_blank', 'noopener')
  }

  const copyPrompt = () => {
    const copying = navigator.clipboard?.writeText?.(prompt)
    if (!copying) {
      setShowPrompt(true)
      return
    }
    copying.then(
      () => setCopied(true),
      () => setShowPrompt(true),
    )
  }

  const openGemini = () => {
    saveAppPromptSnapshot(items)
    started.current = true
    setSent(true)
    setError('')
    // 복사와 새 창 열기 모두 사용자가 누른 순간에 해야 iOS 가 막지 않는다
    copyPrompt()
    window.open(GEMINI_APP_URL, '_blank', 'noopener')
  }

  const shareToGemini = () => {
    saveAppPromptSnapshot(items)
    started.current = true
    setError('')
    // 사진만 공유한다. 글을 함께 넣으면 사진만 받는 앱(Gemini 공유 확장 등)이 공유 창에서 빠질 수 있다.
    // 프롬프트는 먼저 클립보드에 복사해 두고 Gemini 입력 칸에 붙여 넣게 한다
    if (!copied) copyPrompt()
    navigator.share({ files }).then(
      () => setSent(true),
      (caught: unknown) => {
        if (caught instanceof DOMException && caught.name === 'AbortError') return
        setError('공유 창을 열지 못했어요. 한 번 더 눌러 주세요.')
      },
    )
  }

  const read = (value: string) => {
    let answer: AppAnswer
    try {
      answer = parseAppAnswer(value, items, loadAppPromptSnapshot())
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '결과를 읽지 못했어요.')
      return
    }
    if (answer.matches.length === 0 && answer.others.length === 0) {
      setError(emptyAnswerMessage(answer.photos))
      return
    }
    setError('')
    // 모두 맞췄으면 확인 없이 바로 더한다. 못 맞춘 상품이 있으면 더할 소모품을 고르게 한다
    if (answer.others.length === 0) {
      onResult(answer.matches)
      return
    }
    setReview({ matches: answer.matches, others: answer.others.map((other, key) => ({ ...other, key, itemId: '' })) })
  }

  const reviewed = review
    ? mergeMatchRows(
        [
          ...review.matches,
          ...review.others
            .filter((other) => other.itemId)
            .map((other) => ({ itemId: other.itemId, matchedName: other.matchedName, addedQuantity: other.quantity })),
        ],
        (row) => (typeof row.itemId === 'string' ? row.itemId : null),
      )
    : []
  const names = new Map(items.map((item) => [item.id, item.name]))

  const pasteResult = async () => {
    try {
      read(await navigator.clipboard.readText())
    } catch {
      setManual(true)
      setError('클립보드를 읽지 못했어요. 아래 칸을 길게 눌러 붙여 넣어 주세요.')
    }
  }

  if (review) {
    return (
      <Sheet
        open={open}
        onClose={onClose}
        title="Gemini 답 확인"
        description="등록한 소모품과 맞추지 못한 상품이 있어요. 더할 소모품을 고르거나 그대로 두세요."
        footer={
          <Button size="lg" block disabled={reviewed.length === 0} onClick={() => onResult(reviewed)}>
            재고에 더하기{reviewed.length > 0 ? ` (${reviewed.length}개 품목)` : ''}
          </Button>
        }
      >
        <div className="pt-1">
          {review.matches.length > 0 && (
            <section className="mb-4">
              <p className="px-1 text-[13px] font-semibold text-ink-3">바로 더할 것</p>
              <ul className="mt-1.5 flex flex-col gap-1.5">
                {review.matches.map((match) => (
                  <li key={match.itemId} className="flex items-center gap-3 rounded-xl bg-fill px-3.5 py-2.5">
                    <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{names.get(match.itemId)}</span>
                    <span className="text-[15px] text-ink-2 tabular-nums">+{match.addedQuantity}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <p className="px-1 text-[13px] font-semibold text-ink-3">맞추지 못한 상품 {review.others.length}개</p>
          <ul className="mt-1.5 flex flex-col gap-2.5">
            {review.others.map((other) => (
              <li key={other.key} className="rounded-2xl border border-line p-3.5">
                <p className="line-clamp-2 text-[14px] leading-5">{other.matchedName}</p>
                <p className="mt-0.5 text-[13px] leading-[18px] text-ink-3">
                  낱개 <span className="tabular-nums">{other.quantity}</span>개
                </p>
                <div className="relative mt-2.5">
                  <select
                    value={other.itemId}
                    aria-label={`${other.matchedName}, 더할 소모품`}
                    onChange={(event) => {
                      const itemId = event.target.value
                      setReview((prev) =>
                        prev ? { ...prev, others: prev.others.map((o) => (o.key === other.key ? { ...o, itemId } : o)) } : prev,
                      )
                    }}
                    className={`field h-10 appearance-none truncate pr-9 ${other.itemId ? 'font-semibold' : 'text-ink-3'}`}
                  >
                    <option value="">더하지 않음</option>
                    {items.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={18} className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-3" />
                </div>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => setReview(null)}
            className="mt-4 text-[14px] font-semibold text-ink-2 underline underline-offset-2"
          >
            다시 붙여 넣기
          </button>
        </div>
      </Sheet>
    )
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Gemini 앱으로 읽기"
      description={
        sent
          ? 'Gemini 답을 복사했으면 아래 단추를 눌러요. 확인 없이 바로 재고에 더하고, 알림에서 되돌릴 수 있어요.'
          : '사진과 프롬프트를 Gemini 로 보내고, 답을 붙여 넣으면 재고에 바로 더해요.'
      }
      footer={
        manual ? (
          <Button size="lg" block disabled={!text.trim()} onClick={() => read(text)}>
            붙여 넣은 결과로 더하기
          </Button>
        ) : (
          <Button size="lg" block variant={sent ? 'primary' : 'secondary'} onClick={() => void pasteResult()}>
            <ClipboardPaste size={19} />
            결과 붙여넣고 더하기
          </Button>
        )
      }
    >
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => {
          const picked = Array.from(event.target.files ?? [])
          event.target.value = ''
          pickFiles(picked)
        }}
      />
      <ol className="flex flex-col gap-4 pt-1">
        <Step n={1} done={files.length > 0} title="주문내역 사진 고르기">
          {files.length > 0 ? (
            <div className="mt-2 flex items-center gap-3">
              <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto no-scrollbar">
                {urls.map((url, index) => (
                  <img
                    key={url}
                    src={url}
                    alt={`고른 사진 ${index + 1}`}
                    className="size-12 shrink-0 rounded-lg bg-fill object-cover object-top"
                  />
                ))}
              </div>
              <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()}>
                다시 고르기
              </Button>
            </div>
          ) : (
            <>
              <p className="mt-0.5 text-[13px] leading-[18px] text-ink-3">고르지 않고 Gemini 에서 직접 첨부해도 돼요.</p>
              <Button variant="secondary" block className="mt-2.5" onClick={() => fileRef.current?.click()}>
                <ImagePlus size={18} />
                사진 고르기
              </Button>
            </>
          )}
        </Step>

        <Step n={2} done={sent} title={files.length > 0 ? 'Gemini 로 보내기' : '프롬프트 복사하고 Gemini 열기'}>
          <p className="mt-0.5 text-[13px] leading-[18px] text-ink-3">
            {copyable
              ? '사진과 프롬프트를 함께 복사하고 Gemini 를 열어요. Gemini 입력 칸을 길게 눌러 붙여 넣고, 사진이 붙었는지 본 뒤 보내요.'
              : `Gemini 에서 사진을 첨부하고, 복사한 프롬프트를 붙여 넣어 보내요. 등록한 소모품 ${items.length}개가 들어가요.`}
          </p>
          {copyable ? (
            <Button variant={sent ? 'secondary' : 'primary'} block className="mt-2.5" disabled={!pngs} onClick={copyAllAndOpen}>
              {pngs ? <Copy size={17} /> : <LoaderCircle size={17} className="animate-spin" />}
              {pngs ? '사진과 프롬프트 복사하고 Gemini 열기' : '사진 준비 중'}
            </Button>
          ) : (
            <Button variant={sent ? 'secondary' : 'primary'} block className="mt-2.5" onClick={openGemini}>
              <Copy size={17} />
              {copied ? '다시 복사하고 열기' : '복사하고 Gemini 열기'}
            </Button>
          )}
          {files.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] leading-[18px]">
              {shareable && (
                <button type="button" onClick={shareToGemini} className="inline-flex items-center gap-1 font-semibold text-ink-2 underline underline-offset-2">
                  <Send size={13} />
                  공유 창으로 보내기
                </button>
              )}
              {copyable && (
                <button type="button" onClick={openGemini} className="font-semibold text-ink-2 underline underline-offset-2">
                  프롬프트만 복사하고 Gemini 열기
                </button>
              )}
            </div>
          )}
          {showPrompt && (
            <textarea
              readOnly
              value={prompt}
              aria-label="Gemini 에 붙여 넣을 프롬프트"
              onFocus={(event) => event.currentTarget.select()}
              className="mt-2 h-28 w-full resize-none rounded-xl bg-fill p-3 text-[13px] leading-[18px] text-ink-2 outline-none"
            />
          )}
        </Step>

        <Step n={3} done={false} title="답 복사하고 돌아오기">
          <p className="mt-0.5 text-[13px] leading-[18px] text-ink-3">
            Gemini 답에 나온 코드 블록의 복사 단추를 누르고 이 앱으로 돌아와 아래 단추를 눌러요.
          </p>
        </Step>
      </ol>

      {manual ? (
        <textarea
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            if (error) setError('')
          }}
          placeholder="Gemini 답을 여기에 붙여 넣어요"
          aria-label="Gemini 답"
          className="mt-4 h-28 w-full resize-none rounded-xl bg-fill p-3 text-[14px] leading-5 outline-none placeholder:text-ink-3 focus:shadow-[0_0_0_2px_var(--ink-3)]"
        />
      ) : (
        <button
          type="button"
          onClick={() => setManual(true)}
          className="mt-4 text-[14px] font-semibold text-ink-2 underline underline-offset-2"
        >
          직접 붙여 넣기
        </button>
      )}
      <p role="alert" className="mt-2 px-1 text-[13px] leading-[18px] text-bad-ink empty:hidden">
        {error}
      </p>
    </Sheet>
  )
}

function Step({ n, done, title, children }: { n: number; done: boolean; title: string; children?: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span
        className={`grid size-6 shrink-0 translate-y-px place-items-center rounded-full text-[13px] font-bold tabular-nums ${
          done ? 'bg-ok-soft text-ok-ink' : 'bg-fill'
        }`}
      >
        {done ? <Check size={14} strokeWidth={3} /> : n}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] leading-[22px] font-semibold">{title}</p>
        {children}
      </div>
    </li>
  )
}
