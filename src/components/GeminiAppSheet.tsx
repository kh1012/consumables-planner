import { Check, ClipboardPaste, Copy, ExternalLink } from 'lucide-react'
import { useState } from 'react'
import {
  buildAppPrompt,
  GEMINI_APP_URL,
  loadAppPromptSnapshot,
  parseAppResult,
  saveAppPromptSnapshot,
} from '../lib/appPrompt'
import type { ConsumableItem, StockMatch } from '../types'
import { Button } from './Button'
import { Sheet } from './Sheet'

export interface GeminiAppSheetProps {
  open: boolean
  items: ConsumableItem[]
  onClose: () => void
  onResult: (matches: StockMatch[]) => void
}

function canReadClipboard(): boolean {
  return typeof navigator.clipboard?.readText === 'function'
}

/** Gemini 앱에 붙여 넣을 프롬프트를 복사해 주고, 앱이 돌려준 답을 붙여 넣으면 읽는다 */
export function GeminiAppSheet({ open, items, onClose, onResult }: GeminiAppSheetProps) {
  const [copied, setCopied] = useState(false)
  const [showPrompt, setShowPrompt] = useState(false)
  const [manual, setManual] = useState(!canReadClipboard())
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const prompt = buildAppPrompt(items)

  const copyAndOpen = () => {
    saveAppPromptSnapshot(items)
    setError('')
    // 복사와 새 창 열기 모두 사용자가 누른 순간에 해야 iOS 가 막지 않는다
    const copying = navigator.clipboard?.writeText?.(prompt)
    if (copying) {
      copying.then(
        () => setCopied(true),
        () => setShowPrompt(true),
      )
    } else {
      setShowPrompt(true)
    }
    window.open(GEMINI_APP_URL, '_blank', 'noopener')
  }

  const read = (value: string) => {
    try {
      const matches = parseAppResult(value, items, loadAppPromptSnapshot())
      if (matches.length === 0) {
        setError('결과에 등록한 소모품이 없어요. Gemini 답이 [] 였다면 맞는 상품을 찾지 못한 거예요.')
        return
      }
      onResult(matches)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '결과를 읽지 못했어요.')
    }
  }

  const pasteResult = async () => {
    try {
      read(await navigator.clipboard.readText())
    } catch {
      setManual(true)
      setError('클립보드를 읽지 못했어요. 아래 칸을 길게 눌러 붙여 넣어 주세요.')
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Gemini 앱으로 읽기"
      description="Gemini 앱에서 읽고 결과만 붙여 넣어요. API Key 가 없어도 돼요."
      footer={
        manual ? (
          <Button size="lg" block disabled={!text.trim()} onClick={() => read(text)}>
            붙여 넣은 결과 읽기
          </Button>
        ) : (
          <Button size="lg" block onClick={() => void pasteResult()}>
            <ClipboardPaste size={19} />
            결과 붙여넣기
          </Button>
        )
      }
    >
      <ol className="flex flex-col gap-4 pt-1">
        <li className="flex gap-3">
          <StepNo n={1} />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] leading-[22px] font-semibold">프롬프트를 복사하고 Gemini 를 열어요</p>
            <p className="mt-0.5 text-[13px] leading-[18px] text-ink-3">등록한 소모품 {items.length}개가 프롬프트에 들어가요.</p>
            <Button variant="secondary" block className="mt-2.5" onClick={copyAndOpen}>
              {copied ? <Check size={18} /> : <Copy size={17} />}
              {copied ? '복사했어요, 다시 열기' : '프롬프트 복사하고 Gemini 열기'}
              {!copied && <ExternalLink size={15} className="text-ink-3" />}
            </Button>
            {showPrompt && (
              <textarea
                readOnly
                value={prompt}
                aria-label="Gemini 에 붙여 넣을 프롬프트"
                onFocus={(event) => event.currentTarget.select()}
                className="mt-2 h-28 w-full resize-none rounded-xl bg-fill p-3 text-[13px] leading-[18px] text-ink-2 outline-none"
              />
            )}
          </div>
        </li>
        <li className="flex gap-3">
          <StepNo n={2} />
          <p className="flex-1 text-[15px] leading-[22px]">
            Gemini 에서 <b className="font-semibold">주문내역 사진</b>을 첨부하고, 복사한 글을 붙여 넣어 보내요. 여러 장도 돼요.
          </p>
        </li>
        <li className="flex gap-3">
          <StepNo n={3} />
          <p className="flex-1 text-[15px] leading-[22px]">
            답에 나온 <b className="font-semibold">코드 블록의 복사 단추</b>를 누르고 이 앱으로 돌아와요.
          </p>
        </li>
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

function StepNo({ n }: { n: number }) {
  return (
    <span className="grid size-6 shrink-0 translate-y-px place-items-center rounded-full bg-fill text-[13px] font-bold tabular-nums">
      {n}
    </span>
  )
}
