import { CircleSlash, Scale, Telescope, Waypoints, Zap, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import type { Summary } from '../../api/types'
import { useI18n, type Translate } from '../../i18n/context'
import { insights, type InsightKind } from './insights'

type Dimension = 'region' | 'channel' | 'mix'
const DIMENSIONS: readonly Dimension[] = ['region', 'channel', 'mix']

const INSIGHT_ICON: Record<InsightKind, LucideIcon> = {
  driver: Waypoints,
  volume: Scale,
  price: Scale,
  anomaly: Zap,
  cancellations: CircleSlash,
  forecast: Telescope,
}

interface Step {
  key: string
  label: string
  from: number
  to: number
  kind: 'total' | 'up' | 'down'
}

/** Previous revenue, then each part's contribution to the change, biggest gain first, then current revenue. */
function bridge(s: Summary, dimension: Dimension, t: Translate): Step[] {
  const drivers = s.drivers!
  const previous = s.kpis.revenue.previous!
  const deltas =
    dimension === 'mix'
      ? [
          { key: 'volume', label: t('drivers.volume'), delta: drivers.volume },
          { key: 'price', label: t('drivers.price'), delta: drivers.price },
        ]
      : (dimension === 'region'
          ? drivers.region.map((d) => ({
              key: d.key,
              label: t(`region.${d.key}`),
              delta: d.current - d.previous,
            }))
          : drivers.channel.map((d) => ({
              key: d.key,
              label: t(`channel.${d.key}`),
              delta: d.current - d.previous,
            }))
        )
          .filter((d) => Math.abs(d.delta) >= 0.5)
          .sort((a, b) => b.delta - a.delta)
  let level = previous
  return [
    {
      key: 'previous',
      label: t(s.compare === 'year' ? 'compare.yearShort' : 'drivers.previous'),
      from: 0,
      to: previous,
      kind: 'total',
    },
    ...deltas.map(({ key, label, delta }): Step => {
      const from = level
      level += delta
      return { key, label, from, to: level, kind: delta >= 0 ? 'up' : 'down' }
    }),
    { key: 'current', label: t('drivers.current'), from: 0, to: s.kpis.revenue.current, kind: 'total' },
  ]
}

/** Round axis bounds and ticks. The axis starts above zero when the changes are small next to the totals. */
function scale(steps: Step[]) {
  const levels = steps.flatMap((s) => (s.kind === 'total' ? [s.to] : [s.from, s.to]))
  const lo = Math.min(...levels)
  const hi = Math.max(...levels)
  const span = hi - lo || hi || 1
  const rough = (hi + span * 0.15 - Math.max(0, lo - span * 0.9)) / 4
  const magnitude = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 5, 10].map((m) => m * magnitude).find((m) => m >= rough)!
  const floor = Math.max(0, Math.floor((lo - span * 0.9) / step) * step)
  const top = Math.ceil((hi + span * 0.15) / step) * step
  const ticks = Array.from({ length: Math.round((top - floor) / step) + 1 }, (_, i) => floor + i * step)
  return {
    floor,
    ticks,
    pct: (v: number) => ((Math.max(floor, Math.min(top, v)) - floor) / (top - floor)) * 100,
  }
}

function Waterfall({ steps }: { steps: Step[] }) {
  const { t, fmt } = useI18n()
  const { floor, ticks, pct } = scale(steps)
  return (
    <div className="wf">
      <div className="wf-axis" aria-hidden="true">
        {ticks.map((v) => (
          <span key={v} style={{ bottom: `${pct(v)}%` }}>
            {fmt.compactCurrency(v)}
          </span>
        ))}
      </div>
      <ol
        className="wf-plot"
        aria-label={t('drivers.label')}
        style={{ '--n': steps.length } as React.CSSProperties}
      >
        {steps.map((s, i) => {
          const low = pct(Math.min(s.from, s.to))
          const high = pct(Math.max(s.from, s.to))
          return (
            <li key={s.key} className={`wf-step is-${s.kind}`}>
              <span className="wf-col">
                <span
                  className={`wf-bar${s.kind === 'total' && floor > 0 ? ' is-broken' : ''}`}
                  style={{ bottom: `${low}%`, height: `max(${high - low}%, 2px)` }}
                />
                {i < steps.length - 1 && (
                  <span className="wf-link" aria-hidden="true" style={{ bottom: `${pct(s.to)}%` }} />
                )}
                <span className="wf-value" style={{ bottom: `${high}%` }}>
                  {s.kind === 'total' ? fmt.compactCurrency(s.to) : fmt.signedCompact(s.to - s.from)}
                </span>
              </span>
              <span className="wf-label">{s.label}</span>
            </li>
          )
        })}
      </ol>
      {floor > 0 && <p className="wf-note">{t('drivers.axisNote', { value: fmt.compactCurrency(floor) })}</p>}
    </div>
  )
}

/** "What changed": a revenue bridge from the previous period to this one, and the highlights in words. */
export function Drivers({ summary }: { summary: Summary }) {
  const i18n = useI18n()
  const { t } = i18n
  const [choice, setChoice] = useState<Dimension>('region')
  const disabled = (d: Dimension) => d !== 'mix' && Boolean(summary.filters[d])
  const dimension = disabled(choice) ? (DIMENSIONS.find((d) => !disabled(d)) ?? 'mix') : choice
  const list = insights(i18n, summary)

  return (
    <section className="card drivers" aria-labelledby="drivers-title">
      <div className="card-head">
        <div>
          <h2 id="drivers-title">{t('drivers.title')}</h2>
          <p className="chart-hint">
            {summary.drivers
              ? t(summary.compare === 'year' ? 'drivers.hintYear' : 'drivers.hint')
              : t('drivers.noPrevious')}
          </p>
        </div>
        {summary.drivers && (
          <div className="segmented small" role="group" aria-label={t('drivers.by')}>
            {DIMENSIONS.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={d === dimension}
                disabled={disabled(d)}
                onClick={() => setChoice(d)}
              >
                {t(`drivers.${d}`)}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="drivers-body">
        {summary.drivers && <Waterfall steps={bridge(summary, dimension, t)} />}
        <div className="insights">
          <h3>{t('insight.title')}</h3>
          <ul>
            {list.map((item) => {
              const Icon = INSIGHT_ICON[item.kind]
              return (
                <li key={item.kind} className={`insight is-${item.tone}`}>
                  <span className="insight-icon" aria-hidden="true">
                    <Icon size={16} />
                  </span>
                  <p>{item.text}</p>
                </li>
              )
            })}
          </ul>
          <p className="insight-note">{t('insight.method')}</p>
        </div>
      </div>
    </section>
  )
}
