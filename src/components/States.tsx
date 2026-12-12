import { TriangleAlert } from 'lucide-react'
import { useI18n } from '../i18n/context'

export function Loading({ rows = 6 }: { rows?: number }) {
  const { t } = useI18n()
  return (
    <div role="status" className="skeleton-list">
      <span className="visually-hidden">{t('state.loading')}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton" aria-hidden="true" />
      ))}
    </div>
  )
}

export function ErrorState({ onRetry, message }: { onRetry?: () => void; message?: string }) {
  const { t } = useI18n()
  return (
    <div role="alert" className="state state-error">
      <span className="state-icon">
        <TriangleAlert size={24} aria-hidden />
      </span>
      <p>{message ?? t('state.error')}</p>
      {onRetry && (
        <button type="button" className="button" onClick={onRetry}>
          {t('state.retry')}
        </button>
      )}
    </div>
  )
}

export function EmptyState({ message }: { message?: string }) {
  const { t } = useI18n()
  return (
    <div className="state">
      <p>{message ?? t('state.empty')}</p>
    </div>
  )
}
