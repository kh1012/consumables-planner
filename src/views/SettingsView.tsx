import { ArrowDownToLine, ChevronRight, Download, LoaderCircle, Share, SquarePlus, Trash2, Upload } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { ConfirmSheet } from '../components/ConfirmSheet'
import { PageHeader } from '../components/PageHeader'
import { useToast } from '../components/toast-context'
import { parseBackup, saveBackup } from '../lib/backup'
import { isStandalone } from '../lib/standalone'
import type { ConsumableItem } from '../types'

export interface SettingsViewProps {
  items: ConsumableItem[]
  today: string
  onRestore: (items: ConsumableItem[]) => void
  onClearAll: () => void
  /** 새 버전을 받아 두어 다시 열면 바뀌는 상태 */
  updateAvailable: boolean
  onCheckUpdate: () => void
  onUpdate: () => void
}

type Confirm =
  | { type: 'clearAll' }
  | { type: 'restore'; items: ConsumableItem[] }
  | null

/** 빌드 시각을 이 기기 시간대로 "12월 1일 14:05" 처럼 */
function formatBuiltAt(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const time = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
  return `${date.getMonth() + 1}월 ${date.getDate()}일 ${time}`
}

export function SettingsView({
  items,
  today,
  onRestore,
  onClearAll,
  updateAvailable,
  onCheckUpdate,
  onUpdate,
}: SettingsViewProps) {
  const toast = useToast()
  const [confirm, setConfirm] = useState<Confirm>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const standalone = isStandalone()
  const [updating, setUpdating] = useState(false)

  useEffect(() => {
    onCheckUpdate()
  }, [onCheckUpdate])

  const ask = (next: Exclude<Confirm, null>) => {
    setConfirm(next)
    setConfirmOpen(true)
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
    if (confirm.type === 'clearAll') {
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
        <Group title="데이터" footer="불러오면 지금 목록을 백업 내용으로 바꿔요.">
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
            footer="홈 화면 앱은 Safari 와 저장 공간이 따로예요. Safari 에서 쓰던 목록은 백업 파일로 옮겨 주세요."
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
            <span className="flex flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-[16px]">
              버전
              {updateAvailable && (
                <button
                  type="button"
                  disabled={updating}
                  onClick={() => {
                    setUpdating(true)
                    onUpdate()
                  }}
                  className="pressable inline-flex h-7 items-center gap-1 rounded-full bg-primary px-2.5 text-[13px] font-semibold text-on-primary disabled:opacity-60"
                >
                  {updating ? <LoaderCircle size={14} className="animate-spin" /> : <ArrowDownToLine size={14} />}
                  {updating ? '업데이트 중' : '업데이트 있음'}
                </button>
              )}
            </span>
            <span className="text-right text-[15px] text-ink-3 tabular-nums">
              {__APP_VERSION__}
              <span className="block text-[12px] leading-4">
                {__APP_COMMIT__} · {formatBuiltAt(__APP_BUILT_AT__)} 빌드
              </span>
            </span>
          </div>
        </Group>
      </div>

      <ConfirmSheet
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={onConfirm}
        tone={confirm?.type === 'restore' ? 'default' : 'danger'}
        title={confirm?.type === 'clearAll' ? '모든 소모품을 지울까요?' : '백업으로 바꿀까요?'}
        message={
          confirm?.type === 'clearAll'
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
