import type { Kpi } from '../api/types'
import { useI18n } from '../i18n/context'

interface Props {
  label: string
  kpi: Kpi
  format: (value: number) => string
  /** For cancellations, going up is bad news. */
  higherIsBetter?: boolean
}

export function KpiCard({ label, kpi, format, higherIsBetter = true }: Props) {
  const { t, fmt } = useI18n()
  const change = kpi.previous ? (kpi.current - kpi.previous) / kpi.previous : null
  const tone = change === null || change === 0 ? 'neutral' : change > 0 === higherIsBetter ? 'good' : 'bad'

  return (
    <article className="card kpi">
      <h3 className="kpi-label">{label}</h3>
      <p className="kpi-value">{format(kpi.current)}</p>
      {change === null ? (
        <p className="kpi-change neutral">{t('kpi.noPrevious')}</p>
      ) : (
        <p className={`kpi-change ${tone}`}>
          <span aria-hidden="true">{change > 0 ? '▲' : change < 0 ? '▼' : '■'} </span>
          {fmt.change(change)} <span className="muted">{t('kpi.vsPrevious')}</span>
        </p>
      )}
    </article>
  )
}
