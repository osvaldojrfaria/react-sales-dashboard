import type { OrderStatus } from '../api/types'
import { useI18n } from '../i18n/context'

/** Status is never color alone: dot + text label. */
export function StatusBadge({ status }: { status: OrderStatus }) {
  const { t } = useI18n()
  return (
    <span className={`badge badge-${status}`}>
      <span className="badge-dot" aria-hidden="true" />
      {t(`status.${status}`)}
    </span>
  )
}
