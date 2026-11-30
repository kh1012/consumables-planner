import { CircleAlert, X } from 'lucide-react'
import { type ReactNode, useCallback, useEffect, useState } from 'react'
import { ToastContext, type ToastOptions } from './toast-context'

const LEAVE_MS = 160

interface ActiveToast extends ToastOptions {
  id: number
}

let nextId = 1

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ActiveToast | null>(null)
  const [leaving, setLeaving] = useState(false)

  const show = useCallback((options: ToastOptions) => {
    setLeaving(false)
    setToast({ ...options, id: nextId++ })
  }, [])

  const dismiss = useCallback(() => setLeaving(true), [])

  useEffect(() => {
    if (!toast) return
    const duration = toast.duration ?? (toast.action ? 5000 : 2600)
    if (!Number.isFinite(duration)) return
    const timer = window.setTimeout(() => setLeaving(true), duration)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (!leaving) return
    const timer = window.setTimeout(() => {
      setToast(null)
      setLeaving(false)
    }, LEAVE_MS)
    return () => window.clearTimeout(timer)
  }, [leaving])

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        className="toast-layer pointer-events-none fixed inset-x-0 z-[60] flex justify-center px-4"
        aria-live="polite"
      >
        {toast && (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto flex min-h-12 w-full max-w-[448px] items-center gap-2.5 rounded-2xl bg-[#1c1c1e] py-2 pr-2 pl-4 text-[15px] leading-5 text-white shadow-[0_10px_30px_rgb(0_0_0/0.22)] transition-[opacity,translate] ease-out starting:translate-y-2 starting:opacity-0 dark:bg-[#3a3a3c] ${
              leaving ? 'translate-y-2 opacity-0 duration-150' : 'duration-200'
            }`}
          >
            {toast.tone === 'error' && <CircleAlert size={18} className="shrink-0 text-[#ff6961]" />}
            <span className="min-w-0 flex-1 py-1">{toast.message}</span>
            {toast.action ? (
              <button
                type="button"
                className="pressable h-9 shrink-0 rounded-[10px] px-3 text-[15px] font-semibold text-[#64d2ff]"
                onClick={() => {
                  toast.action?.onClick()
                  dismiss()
                }}
              >
                {toast.action.label}
              </button>
            ) : (
              <ToastClose onClick={dismiss} />
            )}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  )
}

function ToastClose({ onClick }: { onClick: () => void }): ReactNode {
  return (
    <button
      type="button"
      aria-label="알림 닫기"
      onClick={onClick}
      className="pressable grid size-9 shrink-0 place-items-center rounded-[10px] text-white/60"
    >
      <X size={17} strokeWidth={2.4} />
    </button>
  )
}
