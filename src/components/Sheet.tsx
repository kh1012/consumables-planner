import { X } from 'lucide-react'
import { type PointerEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

const EXIT_MS = 220

let scrollLocks = 0
function lockScroll() {
  scrollLocks += 1
  if (scrollLocks === 1) {
    document.documentElement.style.overflow = 'hidden'
    document.documentElement.dataset.sheetOpen = ''
  }
}
function unlockScroll() {
  scrollLocks = Math.max(0, scrollLocks - 1)
  if (scrollLocks === 0) {
    document.documentElement.style.overflow = ''
    delete document.documentElement.dataset.sheetOpen
  }
}

/** iOS 키보드가 올라오면 visualViewport 가 줄어든다. 줄어든 만큼 시트를 위로 올린다 */
function useKeyboardInset(active: boolean) {
  const [state, setState] = useState({ inset: 0, height: 0 })
  useEffect(() => {
    const vv = window.visualViewport
    if (!active || !vv) return
    const update = () => {
      const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
      setState({ inset: inset > 60 ? Math.round(inset) : 0, height: Math.round(vv.height) })
    }
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [active])
  return state
}

export interface SheetProps {
  open: boolean
  onClose: () => void
  title?: ReactNode
  description?: ReactNode
  children?: ReactNode
  footer?: ReactNode
  /** false 면 바깥 탭, 끌어내리기, Esc 로 닫지 않는다 */
  dismissible?: boolean
  showClose?: boolean
}

/** 아래에서 올라오는 시트. 손잡이 쪽을 끌어내리거나 바깥을 누르면 닫힌다 */
export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  dismissible = true,
  showClose = true,
}: SheetProps) {
  const [mounted, setMounted] = useState(open)
  const [shown, setShown] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: number; startY: number; lastY: number; lastT: number; velocity: number; dy: number } | null>(
    null,
  )
  const titleId = useId()
  const keyboard = useKeyboardInset(mounted)
  if (open && !mounted) setMounted(true)
  const visible = open && shown

  useEffect(() => {
    if (open) {
      let second = 0
      const first = requestAnimationFrame(() => {
        second = requestAnimationFrame(() => setShown(true))
      })
      return () => {
        cancelAnimationFrame(first)
        cancelAnimationFrame(second)
      }
    }
    const timer = window.setTimeout(() => {
      setMounted(false)
      setShown(false)
    }, EXIT_MS)
    return () => window.clearTimeout(timer)
  }, [open])

  useEffect(() => {
    if (!mounted) return
    lockScroll()
    return unlockScroll
  }, [mounted])

  useEffect(() => {
    if (!open || !dismissible) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, dismissible, onClose])

  useEffect(() => {
    if (visible) panelRef.current?.focus({ preventScroll: true })
  }, [visible])

  if (!mounted) return null

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!dismissible || drag.current || event.button !== 0) return
    if ((event.target as HTMLElement).closest('button, a, input, select, textarea')) return
    const now = performance.now()
    drag.current = { id: event.pointerId, startY: event.clientY, lastY: event.clientY, lastT: now, velocity: 0, dy: 0 }
    event.currentTarget.setPointerCapture(event.pointerId)
    if (panelRef.current) panelRef.current.style.transition = 'none'
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== event.pointerId) return
    const now = performance.now()
    d.velocity = (event.clientY - d.lastY) / Math.max(1, now - d.lastT)
    d.lastY = event.clientY
    d.lastT = now
    const raw = event.clientY - d.startY
    // 위로 끌면 끌수록 덜 움직인다
    d.dy = raw > 0 ? raw : -Math.sqrt(-raw) * 2
    if (panelRef.current) panelRef.current.style.transform = `translateY(${d.dy}px)`
  }

  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== event.pointerId) return
    drag.current = null
    const panel = panelRef.current
    if (panel) {
      panel.style.transition = ''
      panel.style.transform = ''
    }
    if (d.dy > 120 || (d.dy > 12 && d.velocity > 0.45)) onClose()
  }

  const bottomPad = keyboard.inset ? '12px' : 'calc(env(safe-area-inset-bottom) + 12px)'

  return createPortal(
    <div className="fixed inset-0 z-50" role="presentation">
      <div
        aria-hidden
        onClick={dismissible ? onClose : undefined}
        className={`absolute inset-0 bg-scrim transition-opacity ${visible ? 'opacity-100 duration-300' : 'opacity-0 duration-200'}`}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        className={`absolute inset-x-0 mx-auto flex w-full max-w-[480px] flex-col rounded-t-[22px] bg-surface shadow-[0_-10px_40px_rgb(0_0_0/0.14)] outline-none transition-[translate,transform,opacity] ease-drawer motion-reduce:translate-y-0 ${
          visible ? 'translate-y-0 duration-[340ms]' : 'translate-y-full duration-[220ms] motion-reduce:opacity-0'
        }`}
        style={{
          bottom: keyboard.inset,
          maxHeight: keyboard.inset
            ? `${keyboard.height - 12}px`
            : 'calc(100dvh - env(safe-area-inset-top) - 12px)',
        }}
      >
        <div
          className="shrink-0 touch-none px-5 pt-2"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
        >
          <div aria-hidden className="mx-auto h-[5px] w-9 rounded-full bg-fill-strong" />
          {title || (showClose && dismissible) ? (
            <div className="flex items-start gap-3 pt-3 pb-3">
              <div className="min-w-0 flex-1">
                {title && (
                  <h2 id={titleId} className="text-[20px] leading-7 font-bold tracking-[-0.01em]">
                    {title}
                  </h2>
                )}
                {description && <p className="mt-0.5 text-[14px] leading-5 text-ink-3">{description}</p>}
              </div>
              {showClose && dismissible && (
                <button
                  type="button"
                  aria-label="닫기"
                  onClick={onClose}
                  className="pressable -mr-1 grid size-8 shrink-0 place-items-center rounded-full bg-fill text-ink-2"
                >
                  <X size={18} strokeWidth={2.4} />
                </button>
              )}
            </div>
          ) : (
            <div className="h-3" />
          )}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4">{children}</div>
        {footer ? (
          <div className="shrink-0 px-5 pt-1" style={{ paddingBottom: bottomPad }}>
            {footer}
          </div>
        ) : (
          <div className="shrink-0" style={{ height: keyboard.inset ? 0 : 'env(safe-area-inset-bottom)' }} />
        )}
      </div>
    </div>,
    document.body,
  )
}
