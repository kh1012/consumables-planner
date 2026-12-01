import { ClipboardPaste, Eye, EyeOff } from 'lucide-react'
import { useId, useState } from 'react'
import { useToast } from './toast-context'

export interface ApiKeyInputProps {
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  error?: string
  disabled?: boolean
  placeholder?: string
}

function canReadClipboard(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.clipboard?.readText === 'function'
}

/** 키 입력 칸. 비어 있으면 붙여넣기 단추, 글이 있으면 보기 단추를 칸 오른쪽에 둔다 */
export function ApiKeyInput({ value, onChange, onSubmit, error, disabled, placeholder }: ApiKeyInputProps) {
  const toast = useToast()
  const errorId = useId()
  const [reveal, setReveal] = useState(false)
  const showPaste = value === '' && canReadClipboard()

  const paste = async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim()
      if (text) onChange(text)
      else toast({ message: '클립보드가 비어 있어요' })
    } catch {
      toast({ message: '붙여넣기를 쓸 수 없어요. 칸을 길게 눌러 붙여 넣어 주세요.' })
    }
  }

  return (
    <div>
      <div className="relative">
        <input
          type={reveal ? 'text' : 'password'}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') onSubmit()
          }}
          placeholder={placeholder ?? 'AIza 로 시작하는 키'}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
          aria-label="Gemini API Key"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={`field disabled:opacity-60 ${showPaste ? 'pr-28' : 'pr-11'} ${error ? 'shadow-[0_0_0_2px_var(--bad)]' : ''}`}
        />
        {showPaste ? (
          <button
            type="button"
            onClick={() => void paste()}
            disabled={disabled}
            className="pressable absolute top-1/2 right-1.5 inline-flex h-8 -translate-y-1/2 items-center gap-1 rounded-[9px] bg-surface px-2.5 text-[14px] font-semibold text-ink"
          >
            <ClipboardPaste size={15} />
            붙여넣기
          </button>
        ) : (
          <button
            type="button"
            aria-label={reveal ? '키 가리기' : '키 보기'}
            onClick={() => setReveal((v) => !v)}
            className="absolute top-1/2 right-1 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-ink-3"
          >
            {reveal ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
      <p id={errorId} role="alert" className="min-h-0 text-[13px] leading-[18px] text-bad-ink empty:hidden mt-1.5 px-1">
        {error}
      </p>
    </div>
  )
}
