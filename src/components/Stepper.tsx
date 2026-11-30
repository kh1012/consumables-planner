import { Minus, Plus } from 'lucide-react'
import { useState } from 'react'

export interface StepperProps {
  value: number
  onChange: (value: number) => void
  min?: number
  max?: number
  label: string
}

export function Stepper({ value, onChange, min = 0, max = 999, label }: StepperProps) {
  const [text, setText] = useState(String(value))
  const [shownValue, setShownValue] = useState(value)
  // 바깥에서 값이 바뀌면 입력 글도 맞춘다
  if (shownValue !== value) {
    setShownValue(value)
    setText(String(value))
  }

  const commit = (next: number) => onChange(Math.min(max, Math.max(min, next)))

  return (
    <div className="inline-flex h-10 shrink-0 items-center rounded-xl bg-fill" role="group" aria-label={label}>
      <button
        type="button"
        aria-label={`${label} 줄이기`}
        disabled={value <= min}
        onClick={() => commit(value - 1)}
        className="pressable grid size-10 place-items-center rounded-xl text-ink disabled:opacity-30"
      >
        <Minus size={18} strokeWidth={2.4} />
      </button>
      <input
        inputMode="numeric"
        pattern="[0-9]*"
        aria-label={label}
        value={text}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => {
          const digits = event.target.value.replace(/\D/g, '').slice(0, String(max).length)
          setText(digits)
          if (digits !== '') commit(Number(digits))
        }}
        onBlur={() => setText(String(value))}
        className="w-10 bg-transparent text-center text-[17px] font-semibold tabular-nums outline-none"
      />
      <button
        type="button"
        aria-label={`${label} 늘리기`}
        disabled={value >= max}
        onClick={() => commit(value + 1)}
        className="pressable grid size-10 place-items-center rounded-xl text-ink disabled:opacity-30"
      >
        <Plus size={18} strokeWidth={2.4} />
      </button>
    </div>
  )
}
