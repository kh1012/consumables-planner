import type { UrgencyStatus } from '../types'

export const STATUS_STYLE: Record<UrgencyStatus, { badge: string; bar: string; dot: string; label: string }> = {
  ok: { badge: 'bg-ok-soft text-ok-ink', bar: 'bg-ok', dot: 'bg-ok', label: '여유' },
  soon: { badge: 'bg-warn-soft text-warn-ink', bar: 'bg-warn', dot: 'bg-warn', label: '7일 안' },
  overdue: { badge: 'bg-bad-soft text-bad-ink', bar: 'bg-bad', dot: 'bg-bad', label: '지금 교체' },
}
