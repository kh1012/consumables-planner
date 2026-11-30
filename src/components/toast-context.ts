import { createContext, useContext } from 'react'

export interface ToastOptions {
  message: string
  action?: { label: string; onClick: () => void }
  tone?: 'default' | 'error'
  /** ms. Infinity 면 사용자가 닫을 때까지 둔다 */
  duration?: number
}

export const ToastContext = createContext<(options: ToastOptions) => void>(() => {})

export function useToast() {
  return useContext(ToastContext)
}
