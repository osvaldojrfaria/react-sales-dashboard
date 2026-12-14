import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts'
import { CHANNELS, type Channel, type Summary } from '../../api/types'
import { CATEGORY_ICON, STATUS_ICON } from '../../components/icons'
import { SegmentMix } from '../../components/SegmentMix'
import { useI18n } from '../../i18n/context'
import { canTransition, useMediaQuery, usePrefersReducedMotion } from '../../lib/motion'
import { ordersLink, useOverviewQuery } from './filters'

const AXIS = { fill: 'var(--ink-2)', fontSize: 12 }

/** A row of the revenue chart: a bucket of data, or a forecast bucket after the end of the data. */
interface Row {
  date: string
  end: string
  revenue?: number
  previous?: number | null
  orders?: number
  forecast?: number
  band?: [number, number]
  ahead?: boolean
}

/**
 * Pill at the foot of an event line; flips to the left of the line near the right edge.
 * `row` lifts it one pill up, so that neighbours on a narrow chart do not overlap.
 */
function eventLabel(text: string, alignEnd: boolean, row = 0) {
  return function EventLabel({ viewBox }: { viewBox?: { x: number; y: number; height: number } }) {
    if (!viewBox) return null
    const width = text.length * 6.5 + 22
    const x = alignEnd ? viewBox.x - width - 6 : viewBox.x + 6
    const y = viewBox.y + viewBox.height - 30 - row * 28
    return (
      <g className="event-label">
        <rect x={x} y={y} width={width} height={22} rx={11} />
        <text x={x + width / 2} y={y + 15} textAnchor="middle">
          {text}
        </text>
      </g>
    )
  }
}

export function RevenueChart({ summary }: { summary: Summary }) {
  const { t, fmt } = useI18n()
  const navigate = useNavigate()
  const reduced = usePrefersReducedMotion()
  const narrow = useMediaQuery('(max-width: 720px)')
  const motion = { isAnimationActive: !reduced, animationDuration: 900, animationEasing: 'ease-out' as const }
  const actual = summary.revenueSeries
  const ahead = summary.forecast
  // The forecast line starts on the last real bucket so the two lines join.
  const data: Row[] = [
    ...actual.map((p, i) =>
      i === actual.length - 1 && ahead.length
        ? { ...p, forecast: p.revenue, band: [p.revenue, p.revenue] as [number, number] }
        : p,
    ),
    ...ahead.map((f) => ({
      date: f.date,
      end: f.end,
      forecast: f.value,
      band: [f.low, f.high] as [number, number],
      ahead: true,
    })),
  ]
  const eventAt = new Map(summary.events.map((e) => [e.bucket, e]))
  const anomalyAt = new Map(summary.anomalies.map((a) => [a.date, a]))
  const forecastAt = new Map(ahead.map((f) => [f.date, f]))
  const tick = summary.granularity === 'month' ? fmt.month : fmt.day
  const peak = actual.reduce((best, point) => (point.revenue > best.revenue ? point : best), actual[0])
  const hasPrevious = summary.previousFrom !== null
  const baseline = t(summary.compare === 'year' ? 'compare.year' : 'chart.previousPeriod')
  // Dragging across the chart selects a range to zoom into (a mouse shortcut for the date fields).
  const { update } = useOverviewQuery()
  const [drag, setDrag] = useState<{ start: number; end: number } | null>(null)
  const dragged = useRef(false)
  const indexOf = (state: { activeIndex?: unknown; activeTooltipIndex?: unknown } | null) => {
    // Number(null) is 0: without a point under the pointer there is no index.
    const index = Number(state?.activeTooltipIndex ?? state?.activeIndex ?? NaN)
    return Number.isInteger(index) && index >= 0 ? Math.min(index, actual.length - 1) : null
  }
  const selection = drag && {
    first: actual[Math.min(drag.start, drag.end)],
    last: actual[Math.max(drag.start, drag.end)],
  }
  // Keep the peak label inside the plot when the peak sits at either edge.
  const peakIndex = actual.indexOf(peak)
  const peakLabel = peakIndex >= data.length - 2 ? 'left' : peakIndex <= 1 ? 'right' : 'top'
  const label = t('chart.revenueSummary', {
    from: fmt.date(summary.from),
    to: fmt.date(summary.to),
    max: fmt.currency(peak.revenue),
    peak: fmt.date(peak.date),
  })

  function ChartTooltip({ active, payload }: TooltipContentProps) {
    const point = payload?.[0]?.payload as Row | undefined
    if (!active || !point) return null
    const span = fmt.range(point.date, point.end)
    const estimate = forecastAt.get(point.date)
    if (estimate)
      return (
        <div className="tooltip">
          <p className="tooltip-event">{t('chart.forecast')}</p>
          <p className="tooltip-title">{span}</p>
          <p className="tooltip-row">
            <span className="key-line dashed" aria-hidden="true" />
            {t('chart.expected')}
            <strong>{fmt.currency(estimate.value)}</strong>
          </p>
          <p className="tooltip-row muted">
            {t('chart.range')}
            <strong>
              {fmt.compactCurrency(estimate.low)} – {fmt.compactCurrency(estimate.high)}
            </strong>
          </p>
        </div>
      )
    if (point.revenue === undefined) return null
    const change = point.previous ? (point.revenue - point.previous) / point.previous : null
    const event = eventAt.get(point.date)
    const anomaly = anomalyAt.get(point.date)
    return (
      <div className="tooltip">
        {event && <p className="tooltip-event">{t(`event.${event.key}`)}</p>}
        {anomaly && (
          <p className="tooltip-event is-anomaly">
            {t('chart.unusual', {
              change: fmt.change(anomaly.change),
              expected: fmt.compactCurrency(anomaly.expected),
            })}
          </p>
        )}
        <p className="tooltip-title">{span}</p>
        <p className="tooltip-row">
          <span className="key-line" aria-hidden="true" />
          {t('chart.thisPeriod')}
          <strong>{fmt.currency(point.revenue)}</strong>
        </p>
        {point.previous != null && (
          <p className="tooltip-row">
            <span className="key-line dashed" aria-hidden="true" />
            {baseline}
            <strong>{fmt.currency(point.previous)}</strong>
          </p>
        )}
        {change !== null && (
          <p className="tooltip-row muted">
            {t('chart.change')}
            <strong>{fmt.change(change)}</strong>
          </p>
        )}
      </div>
    )
  }

  return (
    <figure className="chart">
      <div className="card-head">
        <div>
          <h2>{t('chart.revenue')}</h2>
          <p className="chart-hint">{t('chart.hint')}</p>
        </div>
        {hasPrevious && (
          <ul className="legend">
            <li>
              <span className="key-line" aria-hidden="true" />
              {t('chart.thisPeriod')}
            </li>
            <li>
              <span className="key-line dashed" aria-hidden="true" />
              {baseline}
            </li>
            {ahead.length > 0 && (
              <li>
                <span className="key-band" aria-hidden="true" />
                {t('chart.forecastRange')}
              </li>
            )}
          </ul>
        )}
      </div>
      <div role="img" aria-label={label} className="chart-plot">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={data}
            margin={{ top: 28, right: 12, bottom: 0, left: 4 }}
            onMouseDown={(state) => {
              const index = indexOf(state)
              dragged.current = false
              if (index !== null) setDrag({ start: index, end: index })
            }}
            onMouseMove={(state) => {
              const index = indexOf(state)
              if (drag && index !== null && index !== drag.end) setDrag({ ...drag, end: index })
            }}
            onMouseUp={() => {
              if (selection && selection.first !== selection.last) {
                dragged.current = true
                update({ from: selection.first.date, to: selection.last.end, period: undefined })
              }
              setDrag(null)
            }}
            onMouseLeave={() => setDrag(null)}
            onClick={(state) => {
              const point = data[Number(state?.activeIndex)]
              if (point && !point.ahead && !dragged.current)
                void navigate(ordersLink(summary, { from: point.date, to: point.end }), {
                  viewTransition: canTransition,
                })
            }}
          >
            <defs>
              <linearGradient id="revenue-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--series-1)" stopOpacity={0.28} />
                <stop offset="100%" stopColor="var(--series-1)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--grid)" vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={tick}
              tick={AXIS}
              stroke="var(--axis)"
              tickLine={false}
              minTickGap={28}
            />
            <YAxis
              tickFormatter={fmt.compactCurrency}
              tick={AXIS}
              width={64}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip content={ChartTooltip} cursor={{ stroke: 'var(--axis)', strokeWidth: 1 }} />
            {hasPrevious && (
              <Line
                dataKey="previous"
                stroke="var(--series-prev)"
                strokeWidth={1.5}
                strokeDasharray="5 5"
                dot={false}
                activeDot={false}
                type="monotone"
                {...motion}
              />
            )}
            {ahead.length > 0 && (
              <ReferenceArea
                x1={actual[actual.length - 1].date}
                x2={ahead[ahead.length - 1].date}
                fill="var(--forecast-zone)"
                stroke="none"
                label={{
                  value: t('chart.forecast'),
                  position: 'insideTopRight',
                  fill: 'var(--ink-2)',
                  fontSize: 12,
                  fontWeight: 700,
                }}
              />
            )}
            {ahead.length > 0 && (
              <Area
                dataKey="band"
                type="monotone"
                stroke="none"
                fill="var(--series-1)"
                fillOpacity={0.18}
                activeDot={false}
                isAnimationActive={false}
              />
            )}
            {ahead.length > 0 && (
              <Line
                dataKey="forecast"
                type="monotone"
                stroke="var(--series-1)"
                strokeWidth={2}
                strokeDasharray="6 4"
                dot={false}
                activeDot={{ r: 5, fill: 'var(--series-1)', stroke: 'var(--surface-ring)', strokeWidth: 2 }}
                isAnimationActive={false}
              />
            )}
            <Area
              dataKey="revenue"
              type="monotone"
              stroke="var(--series-1)"
              strokeWidth={2.5}
              fill="url(#revenue-fill)"
              activeDot={{ r: 6, fill: 'var(--series-1)', stroke: 'var(--surface-ring)', strokeWidth: 2 }}
              {...motion}
            />
            {summary.events.map((e, i) => (
              <ReferenceLine
                key={e.date}
                x={e.bucket}
                stroke="var(--event)"
                strokeDasharray="2 4"
                label={eventLabel(
                  t(`event.${e.key}`),
                  data.findIndex((p) => p.date === e.bucket) > data.length * 0.7,
                  narrow ? i % 2 : 0,
                )}
              />
            ))}
            {summary.anomalies.map((a) => (
              <ReferenceDot
                key={a.date}
                x={a.date}
                y={a.actual}
                r={10}
                fill="none"
                stroke="var(--ink)"
                strokeWidth={1.5}
                strokeDasharray="3 3"
                label={
                  a.date === peak.date
                    ? undefined
                    : {
                        value: fmt.change(a.change),
                        position: a.change > 0 ? 'top' : 'bottom',
                        offset: 14,
                        fill: 'var(--ink)',
                        fontSize: 12,
                        fontWeight: 700,
                      }
                }
              />
            ))}
            {selection && selection.first !== selection.last && (
              <ReferenceArea
                x1={selection.first.date}
                x2={selection.last.date}
                fill="var(--series-1)"
                fillOpacity={0.18}
                stroke="var(--series-1)"
                strokeOpacity={0.7}
                label={{
                  value: t('range.selection', { range: fmt.range(selection.first.date, selection.last.end) }),
                  position: 'insideTop',
                  fill: 'var(--ink)',
                  fontSize: 12,
                  fontWeight: 700,
                }}
              />
            )}
            <ReferenceDot
              x={peak.date}
              y={peak.revenue}
              r={6}
              fill="var(--accent)"
              stroke="var(--surface-ring)"
              strokeWidth={2}
              label={{
                value: `${t('chart.peak')} ${fmt.compactCurrency(peak.revenue)}`,
                position: peakLabel,
                offset: 12,
                fill: 'var(--ink)',
                fontSize: 12,
                fontWeight: 700,
              }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <details className="chart-table">
        <summary>{t('chart.table')}</summary>
        <div className="table-wrap" role="region" aria-label={t('chart.revenue')} tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th scope="col">{t('col.period')}</th>
                <th scope="col" className="num">
                  {t('chart.thisPeriod')}
                </th>
                {hasPrevious && (
                  <th scope="col" className="num">
                    {baseline}
                  </th>
                )}
                <th scope="col" className="num">
                  {t('col.orders')}
                </th>
              </tr>
            </thead>
            <tbody>
              {actual.map((p) => (
                <tr key={p.date}>
                  <td>
                    <Link
                      to={ordersLink(summary, { from: p.date, to: p.end })}
                      viewTransition={canTransition}
                    >
                      {tick(p.date)}
                    </Link>
                  </td>
                  <td className="num">{fmt.currency(p.revenue)}</td>
                  {hasPrevious && (
                    <td className="num">{p.previous === null ? '—' : fmt.currency(p.previous)}</td>
                  )}
                  <td className="num">{fmt.number(p.orders)}</td>
                </tr>
              ))}
              {ahead.map((f) => (
                <tr key={f.date} className="forecast-row">
                  <td>{t('chart.forecastOf', { date: tick(f.date) })}</td>
                  <td className="num">
                    {fmt.currency(f.value)}
                    <span className="range">
                      {fmt.compactCurrency(f.low)} – {fmt.compactCurrency(f.high)}
                    </span>
                  </td>
                  {hasPrevious && <td className="num">—</td>}
                  <td className="num">—</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  )
}

/** HTML bars: crisp at any size, each row a link to the matching orders. */
export function RegionBars({ summary }: { summary: Summary }) {
  const { t, fmt } = useI18n()
  const { query, toggle } = useOverviewQuery()
  const rows = summary.revenueByRegion
  const total = rows.reduce((sum, r) => sum + r.revenue, 0)
  const max = rows[0]?.revenue ?? 1
  return (
    <ul className={`bars${query.region ? ' has-selection' : ''}`}>
      {rows.map((r) => (
        <li key={r.region}>
          <button
            type="button"
            className="bar-row"
            aria-pressed={query.region === r.region}
            onClick={() => toggle('region', r.region)}
          >
            <span className="bar-label">{t(`region.${r.region}`)}</span>
            <span className="bar-value">{fmt.compactCurrency(r.revenue)}</span>
            <span className="bar-share">{fmt.percent(r.revenue / total)}</span>
            <span className="bar-track" aria-hidden="true">
              <span className="bar-fill" style={{ inlineSize: `${(r.revenue / max) * 100}%` }} />
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

export function StatusAndChannels({ summary }: { summary: Summary }) {
  const { t } = useI18n()
  const { query, toggle } = useOverviewQuery()
  const channelColor = ['var(--series-1)', 'var(--slot-2)', 'var(--slot-3)']
  return (
    <>
      <SegmentMix
        title={t('chart.status')}
        segments={summary.statusMix.map(({ status, orders }) => {
          const Icon = STATUS_ICON[status]
          return {
            key: status,
            label: t(`status.${status}`),
            value: orders,
            color: `var(--status-${status})`,
            icon: <Icon size={16} aria-hidden />,
          }
        })}
      />
      <SegmentMix
        title={t('chart.channels')}
        selected={query.channel}
        onSelect={(channel) => toggle('channel', channel as Channel)}
        segments={summary.channelMix.map(({ channel, orders }) => ({
          key: channel,
          label: t(`channel.${channel}`),
          value: orders,
          color: channelColor[CHANNELS.indexOf(channel)],
        }))}
      />
    </>
  )
}

export function TopProducts({ summary }: { summary: Summary }) {
  const { t, fmt } = useI18n()
  return (
    <ol className="products">
      {summary.topProducts.map((p) => {
        const Icon = CATEGORY_ICON[p.category]
        return (
          <li key={p.productId} className="product">
            <span className="product-icon" aria-hidden="true">
              <Icon size={20} />
            </span>
            <span className="product-name">{p.name}</span>
            <span className="product-value">{fmt.currency(p.revenue)}</span>
            <span className="product-meta">
              {t(`category.${p.category}`)} · {fmt.number(p.units)} {t('col.units').toLowerCase()}
            </span>
            <span className="product-share">
              {t('chart.ofRevenue', { share: fmt.percent(p.revenue / summary.kpis.revenue.current) })}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
