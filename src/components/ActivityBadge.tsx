import type { Activity } from '../api/types'
import { useI18n } from '../i18n/context'

/** Never color alone: dot + label. */
export function ActivityBadge({ activity }: { activity: Activity }) {
  const { t } = useI18n()
  return (
    <span className={`badge activity-${activity}`}>
      <span className="badge-dot" aria-hidden="true" />
      {t(`activity.${activity}`)}
    </span>
  )
}
