import { Trash2 } from 'lucide-react'
import { type PointerEvent, type ReactNode, useEffect, useLayoutEffect, useRef } from 'react'

/** 삭제 단추 폭과 카드 사이 틈 */
const ACTION_WIDTH = 84
const GAP = 8
const OPEN_X = -(ACTION_WIDTH + GAP)
/** 이만큼 움직여야 가로 끌기로 본다. 그 전에 세로로 더 움직이면 화면 스크롤에 맡긴다 */
const SLOP = 8
/** 손을 뗄 때 이 속도(px/ms)보다 빠르게 밀었으면 거리와 상관없이 그 방향으로 열고 닫는다 */
const FLICK = 0.3
const SETTLE = 'transform 260ms cubic-bezier(0.32, 0.72, 0, 1)'
const ACTION_SETTLE = 'opacity 200ms ease, transform 260ms cubic-bezier(0.32, 0.72, 0, 1)'

interface Drag {
  pointerId: number
  startX: number
  startY: number
  base: number
  axis: 'x' | 'y' | null
  lastX: number
  lastT: number
  velocity: number
  offset: number
}

export interface SwipeRowProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 삭제 단추 aria-label */
  actionLabel: string
  onAction: () => void
  children: ReactNode
}

/** 끝을 넘겨 끌면 덜 움직이게 한다 */
function damp(x: number): number {
  if (x > 0) return x * 0.2
  if (x < OPEN_X) return OPEN_X + (x - OPEN_X) * 0.3
  return x
}

/**
 * 왼쪽으로 밀면 오른쪽에 삭제 단추가 나오는 줄. 세로로 움직이면 스크롤에 맡기고(touch-action: pan-y),
 * 끌고 난 뒤의 click 은 막는다. 열려 있을 때 줄을 누르거나 바깥을 누르면 닫힌다.
 */
export function SwipeRow({ open, onOpenChange, actionLabel, onAction, children }: SwipeRowProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const actionRef = useRef<HTMLButtonElement>(null)
  const drag = useRef<Drag | null>(null)
  const swallowClick = useRef(false)

  // 끄는 동안은 상태를 바꾸지 않고 transform 만 바로 고친다
  const paint = (x: number, animate: boolean) => {
    const panel = panelRef.current
    const action = actionRef.current
    if (!panel || !action) return
    const progress = Math.min(1, Math.max(0, x / OPEN_X))
    panel.style.transition = animate ? SETTLE : 'none'
    panel.style.transform = x === 0 ? '' : `translate3d(${x}px, 0, 0)`
    action.style.transition = animate ? ACTION_SETTLE : 'none'
    action.style.opacity = String(progress)
    action.style.transform = `scale(${0.9 + 0.1 * progress})`
  }

  useLayoutEffect(() => {
    if (!drag.current) paint(open ? OPEN_X : 0, true)
  }, [open])

  // 열려 있으면 바깥을 누르거나 화면을 스크롤할 때 닫는다
  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: globalThis.PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) onOpenChange(false)
    }
    const onScroll = () => onOpenChange(false)
    document.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('scroll', onScroll)
    }
  }, [open, onOpenChange])

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current) return // 두 번째 손가락은 무시
    // 끈 뒤 click 이 오지 않았으면 다음 누름까지 막지 않게 여기서 푼다
    swallowClick.current = false
    if (event.pointerType === 'mouse' && event.button !== 0) return
    const base = open ? OPEN_X : 0
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      base,
      axis: null,
      lastX: event.clientX,
      lastT: event.timeStamp,
      velocity: 0,
      offset: base,
    }
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.pointerId !== event.pointerId) return
    const dx = event.clientX - d.startX
    const dy = event.clientY - d.startY
    if (d.axis === null) {
      if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return
      if (Math.abs(dy) >= Math.abs(dx)) {
        drag.current = null
        return
      }
      d.axis = 'x'
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    const dt = event.timeStamp - d.lastT
    if (dt > 0) d.velocity = (event.clientX - d.lastX) / dt
    d.lastX = event.clientX
    d.lastT = event.timeStamp
    d.offset = damp(d.base + dx)
    paint(d.offset, false)
  }

  const finish = (event: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const d = drag.current
    if (!d || d.pointerId !== event.pointerId) return
    drag.current = null
    if (d.axis !== 'x') return
    swallowClick.current = true
    let next = d.offset < OPEN_X / 2
    if (cancelled) next = open
    else if (d.velocity < -FLICK) next = true
    else if (d.velocity > FLICK) next = false
    paint(next ? OPEN_X : 0, true)
    if (next !== open) onOpenChange(next)
  }

  return (
    <div
      ref={rootRef}
      className="relative touch-pan-y select-none [-webkit-touch-callout:none]"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(event) => finish(event, false)}
      onPointerCancel={(event) => finish(event, true)}
      onClickCapture={(event) => {
        // 끌고 난 뒤의 click 은 버린다. 열려 있을 때 카드를 누르면 카드에 넘기지 않고 닫기만 한다
        const onAction = actionRef.current?.contains(event.target as Node)
        if (swallowClick.current || (open && !onAction)) {
          event.preventDefault()
          event.stopPropagation()
          if (!swallowClick.current) onOpenChange(false)
        }
        swallowClick.current = false
      }}
    >
      <button
        ref={actionRef}
        type="button"
        aria-label={actionLabel}
        aria-hidden={!open}
        tabIndex={open ? 0 : -1}
        onClick={onAction}
        style={{ width: ACTION_WIDTH, opacity: 0 }}
        className="absolute inset-y-0 right-0 flex origin-right flex-col items-center justify-center gap-1 rounded-[20px] bg-bad text-[13px] font-semibold text-white"
      >
        <Trash2 size={20} strokeWidth={2.2} />
        삭제
      </button>
      <div ref={panelRef} className="relative">
        {children}
      </div>
    </div>
  )
}
