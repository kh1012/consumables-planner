import { ChevronRight, Download, Eye, EyeOff, KeyRound, Share, SquarePlus, Trash2, Upload } from 'lucide-react'
import { type ReactNode, useRef, useState } from 'react'
import { Button } from '../components/Button'
import { ConfirmSheet } from '../components/ConfirmSheet'
import { PageHeader } from '../components/PageHeader'
import { useToast } from '../components/toast-context'
import { useApiKey, useGeminiModel } from '../hooks/useSettings'
import { parseBackup, saveBackup } from '../lib/backup'
import { isStandalone } from '../lib/standalone'
import { DEFAULT_GEMINI_MODEL } from '../services/gemini'
import type { ConsumableItem } from '../types'

export interface SettingsViewProps {
  items: ConsumableItem[]
  today: string
  onRestore: (items: ConsumableItem[]) => void
  onClearAll: () => void
}

type Confirm =
  | { type: 'deleteKey' }
  | { type: 'clearAll' }
  | { type: 'restore'; items: ConsumableItem[] }
  | null

function maskKey(key: string): string {
  if (key.length <= 10) return '•'.repeat(key.length)
  return `${key.slice(0, 4)}••••${key.slice(-4)}`
}

export function SettingsView({ items, today, onRestore, onClearAll }: SettingsViewProps) {
  const toast = useToast()
  const [apiKey, setApiKey, removeApiKey] = useApiKey()
  const [model, setModel, resetModel] = useGeminiModel()
  const [keyDraft, setKeyDraft] = useState('')
  const [reveal, setReveal] = useState(false)
  const [modelDraft, setModelDraft] = useState(model)
  const [confirm, setConfirm] = useState<Confirm>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const standalone = isStandalone()

  const ask = (next: Exclude<Confirm, null>) => {
    setConfirm(next)
    setConfirmOpen(true)
  }

  const saveKey = () => {
    const value = keyDraft.trim()
    if (!value) return
    try {
      setApiKey(value)
      setKeyDraft('')
      setReveal(false)
      toast({ message: 'API Key 를 저장했어요' })
    } catch {
      toast({ message: '저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.', tone: 'error' })
    }
  }

  const commitModel = () => {
    const value = modelDraft.trim()
    if (!value || value === DEFAULT_GEMINI_MODEL) {
      resetModel()
      setModelDraft(DEFAULT_GEMINI_MODEL)
      return
    }
    if (value !== model) {
      setModel(value)
      toast({ message: `모델을 ${value} 로 바꿨어요` })
    }
  }

  const exportBackup = async () => {
    if (items.length === 0) {
      toast({ message: '내보낼 소모품이 없어요' })
      return
    }
    const result = await saveBackup(items, today)
    if (result === 'downloaded') toast({ message: '백업 파일을 내려받았어요' })
    if (result === 'shared') toast({ message: '백업 파일을 저장했어요' })
  }

  const onPickBackup = async (file: File | undefined) => {
    if (!file) return
    try {
      const restored = parseBackup(await file.text())
      ask({ type: 'restore', items: restored })
    } catch (error) {
      toast({ message: error instanceof Error ? error.message : '파일을 읽지 못했어요.', tone: 'error' })
    }
  }

  const onConfirm = () => {
    setConfirmOpen(false)
    if (!confirm) return
    if (confirm.type === 'deleteKey') {
      removeApiKey()
      toast({ message: 'API Key 를 지웠어요' })
    } else if (confirm.type === 'clearAll') {
      onClearAll()
      toast({ message: '모든 소모품을 지웠어요' })
    } else {
      onRestore(confirm.items)
      toast({ message: `백업에서 소모품 ${confirm.items.length}개를 불러왔어요` })
    }
  }

  return (
    <>
      <PageHeader title="설정" />
      <div className="px-4">
        <Group
          title="Gemini API Key"
          footer={
            <>
              키는 이 기기의 브라우저 저장소에만 두고, 주문내역 캡처를 분석할 때 Google Gemini API 로만 보내요.{' '}
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-ink-2 underline underline-offset-2"
              >
                Google AI Studio 에서 키 발급
              </a>
            </>
          }
        >
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-[9px] bg-fill text-ink-2">
              <KeyRound size={17} />
            </span>
            <span className="flex-1 text-[16px]">저장된 키</span>
            <span className={`text-[15px] tabular-nums ${apiKey ? 'font-medium text-ink' : 'text-ink-3'}`}>
              {apiKey ? maskKey(apiKey) : '없음'}
            </span>
          </div>
          <div className="border-t border-line px-4 py-3">
            <div className="relative">
              <input
                type={reveal ? 'text' : 'password'}
                value={keyDraft}
                onChange={(event) => setKeyDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') saveKey()
                }}
                placeholder={apiKey ? '새 키로 바꾸기' : 'AIza 로 시작하는 키 붙여넣기'}
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="done"
                aria-label="Gemini API Key"
                className="field pr-11"
              />
              <button
                type="button"
                aria-label={reveal ? '키 가리기' : '키 보기'}
                onClick={() => setReveal((v) => !v)}
                className="absolute top-1/2 right-1 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-ink-3"
              >
                {reveal ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            <div className="mt-2.5 flex gap-2">
              <Button className="flex-1" onClick={saveKey} disabled={!keyDraft.trim()}>
                저장
              </Button>
              {apiKey && (
                <Button variant="danger-soft" onClick={() => ask({ type: 'deleteKey' })}>
                  삭제
                </Button>
              )}
            </div>
          </div>
          <div className="flex items-center gap-3 border-t border-line px-4 py-2.5">
            <label htmlFor="gemini-model" className="shrink-0 text-[16px]">
              모델
            </label>
            <input
              id="gemini-model"
              value={modelDraft}
              onChange={(event) => setModelDraft(event.target.value)}
              onBlur={commitModel}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur()
              }}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="done"
              className="min-w-0 flex-1 bg-transparent py-1.5 text-right text-[16px] text-ink-2 outline-none"
            />
          </div>
        </Group>

        <Group title="데이터" footer="백업 파일에는 API Key 를 넣지 않아요. 불러오면 지금 목록을 백업 내용으로 바꿔요.">
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="flex-1 text-[16px]">등록된 소모품</span>
            <span className="text-[15px] text-ink-3 tabular-nums">{items.length}개</span>
          </div>
          <Row icon={<Download size={17} />} label="백업 내보내기" detail="JSON" onClick={exportBackup} />
          <Row icon={<Upload size={17} />} label="백업 불러오기" onClick={() => fileRef.current?.click()} />
          <Row
            icon={<Trash2 size={17} />}
            label="모든 소모품 지우기"
            tone="danger"
            onClick={() => ask({ type: 'clearAll' })}
            disabled={items.length === 0}
          />
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              void onPickBackup(file)
            }}
          />
        </Group>

        {!standalone && (
          <Group
            title="홈 화면에 추가"
            footer="홈 화면 앱은 Safari 와 저장 공간이 따로예요. 앱으로 연 뒤 API Key 를 다시 넣거나 백업 파일로 옮겨 주세요."
          >
            <ol className="flex flex-col gap-3 px-4 py-3.5 text-[15px] leading-[22px] text-ink-2">
              <li className="flex items-center gap-3">
                <Step n={1} />
                <span>
                  Safari 아래쪽 <Share size={16} className="mx-0.5 inline -translate-y-px text-ink" /> 공유 단추를 누르세요
                </span>
              </li>
              <li className="flex items-center gap-3">
                <Step n={2} />
                <span>
                  <SquarePlus size={16} className="mr-1 inline -translate-y-px text-ink" />
                  홈 화면에 추가를 고르세요
                </span>
              </li>
              <li className="flex items-center gap-3">
                <Step n={3} />
                <span>오른쪽 위 추가를 누르면 앱처럼 열려요</span>
              </li>
            </ol>
          </Group>
        )}

        <Group title="정보" footer="모든 데이터는 이 기기에만 저장돼요. 서버로 보내지 않아요.">
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="flex-1 text-[16px]">버전</span>
            <span className="text-[15px] text-ink-3 tabular-nums">{__APP_VERSION__}</span>
          </div>
        </Group>
      </div>

      <ConfirmSheet
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={onConfirm}
        tone={confirm?.type === 'restore' ? 'default' : 'danger'}
        title={
          confirm?.type === 'deleteKey'
            ? 'API Key 를 지울까요?'
            : confirm?.type === 'clearAll'
              ? '모든 소모품을 지울까요?'
              : '백업으로 바꿀까요?'
        }
        message={
          confirm?.type === 'deleteKey'
            ? '지우면 주문내역 입고를 쓰려면 키를 다시 넣어야 해요.'
            : confirm?.type === 'clearAll'
              ? `소모품 ${items.length}개와 교체 기록이 모두 지워져요. 되돌릴 수 없어요.`
              : confirm?.type === 'restore'
                ? `지금 목록 ${items.length}개를 백업의 ${confirm.items.length}개로 바꿔요.`
                : undefined
        }
        confirmLabel={confirm?.type === 'restore' ? '불러오기' : '지우기'}
      />
    </>
  )
}

function Group({ title, footer, children }: { title?: string; footer?: ReactNode; children: ReactNode }) {
  return (
    <section className="mb-7">
      {title && <h2 className="mb-2 px-4 text-[13px] font-semibold text-ink-3">{title}</h2>}
      <div className="overflow-hidden rounded-[20px] bg-surface">{children}</div>
      {footer && <p className="mt-2 px-4 text-[13px] leading-[19px] text-ink-3">{footer}</p>}
    </section>
  )
}

function Row({
  icon,
  label,
  detail,
  tone = 'default',
  disabled,
  onClick,
}: {
  icon: ReactNode
  label: string
  detail?: string
  tone?: 'default' | 'danger'
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex w-full items-center gap-3 border-t border-line px-4 py-3 text-left transition-colors duration-150 active:bg-fill disabled:opacity-40"
    >
      <span
        className={`grid size-8 shrink-0 place-items-center rounded-[9px] ${
          tone === 'danger' ? 'bg-bad-soft text-bad-ink' : 'bg-fill text-ink-2'
        }`}
      >
        {icon}
      </span>
      <span className={`flex-1 text-[16px] ${tone === 'danger' ? 'text-bad-ink' : ''}`}>{label}</span>
      {detail && <span className="text-[15px] text-ink-3">{detail}</span>}
      {tone !== 'danger' && <ChevronRight size={18} className="text-ink-3" />}
    </button>
  )
}

function Step({ n }: { n: number }) {
  return (
    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-fill text-[13px] font-bold text-ink tabular-nums">
      {n}
    </span>
  )
}
