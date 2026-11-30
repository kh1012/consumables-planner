import { History, Trash2 } from 'lucide-react'
import { type FormEvent, type ReactNode, useId, useState } from 'react'
import { formatCompact, formatDate, isISODate } from '../lib/date'
import { isKnownCategory, MAX_CYCLE_DAYS, MAX_NAME_LENGTH, MAX_SPARE } from '../lib/items'
import { CYCLE_PRESETS, ITEM_PRESETS } from '../lib/presets'
import { getSchedule, remainingText } from '../lib/schedule'
import { CATEGORIES, type ConsumableItem, type ItemDraft } from '../types'
import { Button } from './Button'
import { Sheet } from './Sheet'
import { Stepper } from './Stepper'
import { DdayBadge } from './status'

export interface ItemFormSheetProps {
  open: boolean
  /** 고칠 품목. 없으면 새로 만든다 */
  item?: ConsumableItem
  initial: ItemDraft
  today: string
  onSubmit: (draft: ItemDraft) => void
  onDelete?: () => void
  onClose: () => void
}

const HISTORY_LIMIT = 12

export function ItemFormSheet({ open, item, initial, today, onSubmit, onDelete, onClose }: ItemFormSheetProps) {
  const formId = useId()
  const [name, setName] = useState(initial.name)
  const [category, setCategory] = useState(initial.category)
  const [cycleText, setCycleText] = useState(String(initial.cycleDays))
  const [lastReplacedAt, setLastReplacedAt] = useState(initial.lastReplacedAt)
  const [spareCount, setSpareCount] = useState(initial.spareCount)

  const editing = Boolean(item)
  const cycleDays = Number(cycleText)
  const cycleValid = cycleText !== '' && Number.isInteger(cycleDays) && cycleDays >= 1 && cycleDays <= MAX_CYCLE_DAYS
  const dateValid = isISODate(lastReplacedAt)
  const valid = name.trim().length > 0 && cycleValid && dateValid
  const preview = cycleValid && dateValid ? getSchedule({ cycleDays, lastReplacedAt }, today) : null
  const categories = isKnownCategory(initial.category) ? [...CATEGORIES] : [...CATEGORIES, initial.category]
  const history = item ? [...item.history].reverse() : []

  const submit = (event?: FormEvent) => {
    event?.preventDefault()
    if (!valid) return
    onSubmit({ name: name.trim(), category, cycleDays, lastReplacedAt, spareCount })
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={editing ? '소모품 고치기' : '소모품 추가'}
      footer={
        <Button type="submit" form={formId} size="lg" block disabled={!valid}>
          {editing ? '저장' : '추가'}
        </Button>
      }
    >
      <form id={formId} onSubmit={submit} className="flex flex-col gap-5 pt-1">
        <Field label="품목명" htmlFor={`${formId}-name`}>
          <input
            id={`${formId}-name`}
            value={name}
            maxLength={MAX_NAME_LENGTH}
            onChange={(event) => setName(event.target.value)}
            placeholder="예: 오랄비 칫솔모"
            autoComplete="off"
            enterKeyHint="done"
            className="field"
          />
          {!editing && !name && (
            <div className="no-scrollbar -mx-5 mt-2.5 flex gap-2 overflow-x-auto px-5">
              {ITEM_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => {
                    setName(preset.name)
                    setCategory(preset.category)
                    setCycleText(String(preset.cycleDays))
                  }}
                  className="pressable h-8 shrink-0 rounded-full border border-line px-3 text-[14px] font-medium text-ink-2"
                >
                  {preset.name}
                </button>
              ))}
            </div>
          )}
        </Field>

        <Field label="카테고리">
          <div
            className="grid gap-1 rounded-xl bg-fill p-1"
            style={{ gridTemplateColumns: `repeat(${categories.length}, minmax(0, 1fr))` }}
            role="radiogroup"
            aria-label="카테고리"
          >
            {categories.map((option) => {
              const active = option === category
              return (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setCategory(option)}
                  className={`h-9 truncate rounded-[9px] px-1 text-[15px] font-semibold transition-colors duration-150 ${
                    active ? 'bg-surface text-ink shadow-[0_1px_3px_rgb(0_0_0/0.12)] dark:bg-fill-strong' : 'text-ink-2'
                  }`}
                >
                  {option}
                </button>
              )
            })}
          </div>
        </Field>

        <Field label="교체 주기" htmlFor={`${formId}-cycle`}>
          <div className="relative">
            <input
              id={`${formId}-cycle`}
              inputMode="numeric"
              pattern="[0-9]*"
              value={cycleText}
              onChange={(event) => setCycleText(event.target.value.replace(/\D/g, '').slice(0, 4))}
              className="field pr-10 tabular-nums"
              aria-invalid={!cycleValid}
            />
            <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-[16px] text-ink-3">
              일
            </span>
          </div>
          <div className="mt-2.5 grid grid-cols-6 gap-1.5">
            {CYCLE_PRESETS.map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setCycleText(String(days))}
                aria-pressed={cycleDays === days}
                className={`pressable h-8 rounded-lg text-[14px] font-semibold tabular-nums ${
                  cycleDays === days ? 'bg-primary text-on-primary' : 'bg-fill text-ink-2'
                }`}
              >
                {days}
              </button>
            ))}
          </div>
          {!cycleValid && cycleText !== '' && (
            <p className="mt-1.5 text-[13px] text-bad-ink">1 ~ {MAX_CYCLE_DAYS}일 사이로 넣어 주세요.</p>
          )}
        </Field>

        <Field label="마지막 교체일" htmlFor={`${formId}-date`}>
          <div className="flex gap-2">
            <input
              id={`${formId}-date`}
              type="date"
              value={lastReplacedAt}
              max={today}
              onChange={(event) => setLastReplacedAt(event.target.value)}
              className="field date-input min-w-0 flex-1"
            />
            <Button
              variant="secondary"
              onClick={() => setLastReplacedAt(today)}
              disabled={lastReplacedAt === today}
              className="h-11"
            >
              오늘
            </Button>
          </div>
        </Field>

        <Field label="여분 재고">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[15px] text-ink-2">보유 중인 여분 수량</span>
            <div className="flex items-center gap-2">
              <Stepper value={spareCount} onChange={setSpareCount} min={0} max={MAX_SPARE} label="여분 재고" />
              <span className="text-[15px] text-ink-3">개</span>
            </div>
          </div>
        </Field>

        {preview && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-line px-4 py-3">
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-ink-3">다음 교체 예정</p>
              <p className="mt-0.5 text-[16px] font-semibold">
                {formatDate(preview.nextDate, today)}{' '}
                <span className="text-[14px] font-normal text-ink-3">{remainingText(preview.daysLeft)}</span>
              </p>
            </div>
            <DdayBadge daysLeft={preview.daysLeft} status={preview.status} />
          </div>
        )}

        {item && (
          <section>
            <h3 className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-ink-3">
              <History size={15} />
              교체 기록 {item.history.length}번
            </h3>
            {history.length === 0 ? (
              <p className="rounded-xl bg-fill px-3.5 py-3 text-[14px] text-ink-3">
                아직 기록이 없어요. 교체 완료를 누르면 이전 교체일이 여기에 쌓여요.
              </p>
            ) : (
              <ol className="flex flex-wrap gap-1.5">
                {history.slice(0, HISTORY_LIMIT).map((date, index) => (
                  <li key={`${date}-${index}`} className="rounded-lg bg-fill px-2.5 py-1.5 text-[13px] text-ink-2 tabular-nums">
                    {formatCompact(date)}
                  </li>
                ))}
                {history.length > HISTORY_LIMIT && (
                  <li className="px-1 py-1.5 text-[13px] text-ink-3">외 {history.length - HISTORY_LIMIT}개</li>
                )}
              </ol>
            )}
          </section>
        )}

        {item && onDelete && (
          <Button variant="danger-soft" block onClick={onDelete}>
            <Trash2 size={17} />이 소모품 삭제
          </Button>
        )}
      </form>
    </Sheet>
  )
}

function Field({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div>
      {htmlFor ? (
        <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-semibold text-ink-3">
          {label}
        </label>
      ) : (
        <p className="mb-1.5 text-[13px] font-semibold text-ink-3">{label}</p>
      )}
      {children}
    </div>
  )
}
