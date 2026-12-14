import { AnimatedNumber } from './AnimatedNumber'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import type { Kpi } from '../api/types'
import { useI18n } from '../i18n/context'
import { Sparkline } from './Sparkline'

interface Props {
  label: string
  kpi: Kpi
  format: (value: number) => string
  trend: number[]
  /** For cancellations, going up is bad news. */
  higherIsBetter?: boolean
  /** What the change is measured against; "vs previous period" by default. */
  versus?: string
}

export function KpiCard({ label, kpi, format, trend, higherIsBetter = true, versus }: Props) {
  const { t, fmt } = useI18n()
  const change = kpi.previous ? (kpi.current - kpi.previous) / kpi.previous : null
  const tone = !change ? 'neutral' : change > 0 === higherIsBetter ? 'good' : 'bad'
  const Arrow = change && change < 0 ? ArrowDownRight : ArrowUpRight

  return (
    <article className="card kpi">
      <h3 className="kpi-label">{label}</h3>
      <p className="kpi-value">
        <AnimatedNumber value={kpi.current} format={format} />
      </p>
      <p className="kpi-foot">
        {change === null ? (
          <span className="chip neutral">
            {kpi.previous === null ? t('kpi.noPrevious') : t('kpi.wasZero', { value: format(0) })}
          </span>
        ) : (
          <>
            <span className={`chip ${tone}`}>
              <Arrow size={16} aria-hidden />
              {fmt.change(change)}
            </span>
            <span className="muted">{versus ?? t('kpi.vsPrevious')}</span>
          </>
        )}
      </p>
      <Sparkline values={trend} />
    </article>
  )
}
