import type { ReactNode } from 'react'
import { Button } from './Button'
import { Sheet } from './Sheet'

export interface ConfirmSheetProps {
  open: boolean
  title: ReactNode
  message?: ReactNode
  icon?: ReactNode
  confirmLabel: string
  cancelLabel?: string
  tone?: 'default' | 'danger'
  onConfirm: () => void
  onClose: () => void
}

export function ConfirmSheet({
  open,
  title,
  message,
  icon,
  confirmLabel,
  cancelLabel = '취소',
  tone = 'default',
  onConfirm,
  onClose,
}: ConfirmSheetProps) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      showClose={false}
      footer={
        <div className="flex flex-col gap-2">
          <Button size="lg" block variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm}>
            {confirmLabel}
          </Button>
          <Button size="lg" block variant="secondary" onClick={onClose}>
            {cancelLabel}
          </Button>
        </div>
      }
    >
      <div className="pt-1 pb-2 text-center">
        {icon && <div className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-fill text-ink">{icon}</div>}
        <h2 className="text-[19px] leading-7 font-bold tracking-[-0.01em]">{title}</h2>
        {message && <div className="mt-1.5 text-[15px] leading-[22px] text-ink-2">{message}</div>}
      </div>
    </Sheet>
  )
}
