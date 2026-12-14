import type { Summary } from '../../api/types'
import type { I18n } from '../../i18n/context'

export type InsightKind = 'driver' | 'volume' | 'price' | 'forecast' | 'anomaly' | 'cancellations'

export interface Insight {
  kind: InsightKind
  tone: 'good' | 'bad' | 'neutral'
  text: string
}

/**
 * The few sentences an analyst would write under the chart, derived from the numbers.
 * Order matters: what changed, why, what was unusual, what comes next.
 */
export function insights({ t, fmt }: Pick<I18n, 't' | 'fmt'>, s: Summary): Insight[] {
  const list: Insight[] = []
  const { revenue, cancellationRate } = s.kpis
  const tone = (n: number) => (n > 0 ? 'good' : n < 0 ? 'bad' : 'neutral')

  if (s.drivers && revenue.previous !== null) {
    // Break the change down by a dimension that is not filtered to a single value.
    const byRegion = !s.filters.region
    const breakdown = !(s.filters.region && s.filters.channel)
    const parts = (byRegion ? s.drivers.region : s.drivers.channel).map((d) => ({
      name: t(byRegion ? `region.${d.key as 'eu'}` : `channel.${d.key as 'web'}`),
      delta: d.current - d.previous,
    }))
    const top = parts.reduce((best, p) => (Math.abs(p.delta) > Math.abs(best.delta) ? p : best), parts[0])
    if (breakdown && top.delta !== 0)
      list.push({
        kind: 'driver',
        tone: tone(top.delta),
        text: t('insight.driver', {
          name: top.name,
          delta: fmt.signedCompact(top.delta),
          total: fmt.signedCompact(revenue.current - revenue.previous),
        }),
      })

    const { volume, price } = s.drivers
    const volumeLed = Math.abs(volume) >= Math.abs(price)
    list.push({
      kind: volumeLed ? 'volume' : 'price',
      tone: tone(volumeLed ? volume : price),
      text: t(volumeLed ? 'insight.volume' : 'insight.price', {
        volume: fmt.signedCompact(volume),
        price: fmt.signedCompact(price),
      }),
    })
  }

  const odd = s.anomalies.reduce<Summary['anomalies'][number] | null>(
    (worst, a) => (!worst || Math.abs(a.change) > Math.abs(worst.change) ? a : worst),
    null,
  )
  if (odd) {
    const point = s.revenueSeries.find((p) => p.date === odd.date)!
    list.push({
      kind: 'anomaly',
      tone: tone(odd.change),
      text: t('insight.anomaly', {
        when:
          s.granularity === 'month'
            ? fmt.monthYear(point.date)
            : point.date === point.end
              ? fmt.date(point.date)
              : `${fmt.day(point.date)} – ${fmt.date(point.end)}`,
        change: fmt.change(odd.change),
        expected: fmt.compactCurrency(odd.expected),
      }),
    })
  } else if (cancellationRate.previous !== null) {
    const points = (cancellationRate.current - cancellationRate.previous) * 100
    if (Math.abs(points) >= 0.05)
      list.push({
        kind: 'cancellations',
        tone: tone(-points),
        text: t(points < 0 ? 'insight.cancelDown' : 'insight.cancelUp', {
          points: fmt.decimal(Math.abs(points)),
          rate: fmt.percent(cancellationRate.current),
        }),
      })
  }

  if (s.thinData)
    list.push({
      kind: 'forecast',
      tone: 'neutral',
      text: t('insight.thin', { unit: t(`unit.${s.granularity}`) }),
    })
  else if (s.forecast.length) {
    const total = s.forecast.reduce((sum, f) => sum + f.value, 0)
    list.push({
      kind: 'forecast',
      tone: 'neutral',
      text: t('insight.forecast', {
        horizon: t(`horizon.${s.granularity}`),
        value: fmt.compactCurrency(total),
      }),
    })
  }
  return list
}
