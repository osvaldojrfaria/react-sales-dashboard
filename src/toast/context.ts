import { createContext, use } from 'react'

export type ToastTone = 'success' | 'error'
export interface Toast {
  id: number
  tone: ToastTone
  message: string
}

export const ToastContext = createContext<((tone: ToastTone, message: string) => void) | null>(null)

export function useToast() {
  const notify = use(ToastContext)
  if (!notify) throw new Error('useToast must be used inside <ToastProvider>')
  return notify
}
