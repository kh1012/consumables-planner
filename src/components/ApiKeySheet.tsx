import { Check, ExternalLink, ImagePlus, LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import { useApiKeyEntry, type SaveResult } from '../hooks/useApiKeyEntry'
import { GEMINI_KEY_URL } from '../services/gemini'
import { ApiKeyInput } from './ApiKeyInput'
import { Button } from './Button'
import { Sheet } from './Sheet'

export interface ApiKeySheetProps {
  open: boolean
  /** first: 키가 없어 처음 넣음, retry: 키가 틀려 다시 넣음 */
  mode: 'first' | 'retry'
  onClose: () => void
  onSaved: (result: SaveResult) => void
  /** 있으면 저장한 뒤 시트를 닫지 않고 이 단추를 보여 준다(파일 고르기는 사용자가 누른 순간에만 열 수 있어서) */
  next?: { label: string; onClick: () => void }
}

/** 주문내역 입고에서 바로 Gemini API Key 를 넣는 시트 */
export function ApiKeySheet({ open, mode, onClose, onSaved, next }: ApiKeySheetProps) {
  const [saved, setSaved] = useState<SaveResult | null>(null)
  const entry = useApiKeyEntry((result) => {
    onSaved(result)
    if (next) setSaved(result)
  })

  if (saved && next) {
    return (
      <Sheet
        open={open}
        onClose={onClose}
        footer={
          <Button size="lg" block onClick={next.onClick}>
            <ImagePlus size={19} />
            {next.label}
          </Button>
        }
      >
        <div className="flex flex-col items-center pt-2 pb-4 text-center">
          <div className="grid size-12 place-items-center rounded-full bg-ok-soft text-ok-ink">
            <Check size={24} strokeWidth={2.6} />
          </div>
          <p className="mt-4 text-[19px] font-bold">키를 저장했어요</p>
          <p className="mt-1 max-w-[300px] text-[15px] leading-[22px] text-ink-2">
            {saved === 'verified'
              ? '이제 쇼핑몰 주문내역 캡처를 올리면 재고를 채워 드려요.'
              : '지금은 키를 확인하지 못했어요. 캡처를 올릴 때 다시 확인해요.'}
          </p>
        </div>
      </Sheet>
    )
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={mode === 'retry' ? 'API Key 다시 넣기' : 'Gemini API Key 넣기'}
      description={
        mode === 'retry'
          ? '지금 키로는 분석할 수 없었어요. 새 키를 넣으면 같은 캡처로 다시 분석해요.'
          : '주문내역 캡처를 읽을 때 써요. 키는 이 기기에만 저장돼요.'
      }
      footer={
        <Button size="lg" block disabled={!entry.draft.trim() || entry.checking} onClick={() => void entry.submit()}>
          {entry.checking ? (
            <>
              <LoaderCircle size={19} className="animate-spin" />
              키 확인 중
            </>
          ) : (
            '저장'
          )}
        </Button>
      }
    >
      <div className="pt-1">
        <ApiKeyInput
          value={entry.draft}
          onChange={entry.setDraft}
          onSubmit={() => void entry.submit()}
          error={entry.error}
          disabled={entry.checking}
        />
        <div className="mt-4 rounded-2xl bg-fill px-4 py-3.5">
          <p className="text-[14px] font-semibold">키가 없다면</p>
          <ol className="mt-1.5 list-decimal pl-4 text-[14px] leading-[21px] text-ink-2 marker:text-ink-3">
            <li>Google AI Studio 에 Google 계정으로 로그인</li>
            <li>Create API key 를 눌러 키 만들기</li>
            <li>복사한 키를 위 칸에 붙여넣기</li>
          </ol>
          <a
            href={GEMINI_KEY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="pressable-soft mt-3 inline-flex items-center gap-1 text-[14px] font-semibold text-ink underline underline-offset-2"
          >
            Google AI Studio 열기
            <ExternalLink size={14} />
          </a>
        </div>
      </div>
    </Sheet>
  )
}
