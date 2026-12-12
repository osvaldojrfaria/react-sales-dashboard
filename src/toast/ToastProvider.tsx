import { CircleCheck, TriangleAlert, X } from 'lucide-react'
import { useCallback, useRef, useState, type ReactNode } from 'react'
import { useI18n } from '../i18n/context'
import { ToastContext, type Toast, type ToastTone } from './context'

const DURATION = 5000

/** Short notices. Errors are announced at once (role=alert), the rest politely. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n()
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextId = useRef(1)
  const dismiss = useCallback(
    (id: number) => setToasts((list) => list.filter((toast) => toast.id !== id)),
    [],
  )
  const notify = useCallback(
    (tone: ToastTone, message: string) => {
      const id = nextId.current++
      setToasts((list) => [...list.slice(-2), { id, tone, message }])
      setTimeout(() => dismiss(id), DURATION)
    },
    [dismiss],
  )

  return (
    <ToastContext value={notify}>
      {children}
      <div className="toasts">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`toast toast-${toast.tone}`}
            role={toast.tone === 'error' ? 'alert' : 'status'}
          >
            {toast.tone === 'error' ? (
              <TriangleAlert size={18} aria-hidden />
            ) : (
              <CircleCheck size={18} aria-hidden />
            )}
            <span>{toast.message}</span>
            <button type="button" className="icon-button" onClick={() => dismiss(toast.id)}>
              <X size={16} aria-hidden />
              <span className="visually-hidden">{t('toast.close')}</span>
            </button>
          </div>
        ))}
      </div>
    </ToastContext>
  )
}
