import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts'
import { CHANNELS, type Summary } from '../../api/types'
import { CATEGORY_ICON, STATUS_ICON } from '../../components/icons'
import { useI18n } from '../../i18n/context'
import { usePrefersReducedMotion } from '../../lib/motion'

const AXIS = { fill: 'var(--ink-2)', fontSize: 12 }
const ordersLink = (params: Record<string, string>) => `/orders?${new URLSearchParams(params)}`

/** Pill at the foot of an event line; flips to the left of the line near the right edge. */
function eventLabel(text: string, alignEnd: boolean) {
  return function EventLabel({ viewBox }: { viewBox?: { x: number; y: number; height: number } }) {
    if (!viewBox) return null
    const width = text.length * 6.5 + 22
    const x = alignEnd ? viewBox.x - width - 6 : viewBox.x + 6
    const y = viewBox.y + viewBox.height - 30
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
  const motion = { isAnimationActive: !reduced, animationDuration: 900, animationEasing: 'ease-out' as const }
  const data = summary.revenueSeries
  const eventAt = new Map(summary.events.map((e) => [e.bucket, e]))
  const tick = summary.granularity === 'month' ? fmt.month : fmt.day
  const peak = data.reduce((best, point) => (point.revenue > best.revenue ? point : best), data[0])
  const hasPrevious = summary.previousFrom !== null
  // Keep the peak label inside the plot when the peak sits at either edge.
  const peakIndex = data.indexOf(peak)
  const peakLabel = peakIndex >= data.length - 2 ? 'left' : peakIndex <= 1 ? 'right' : 'top'
  const label = t('chart.revenueSummary', {
    from: fmt.date(summary.from),
    to: fmt.date(summary.to),
    max: fmt.currency(peak.revenue),
    peak: fmt.date(peak.date),
  })

  function ChartTooltip({ active, payload }: TooltipContentProps) {
    const point = payload?.[0]?.payload as Summary['revenueSeries'][number] | undefined
    if (!active || !point) return null
    const change = point.previous ? (point.revenue - point.previous) / point.previous : null
    const event = eventAt.get(point.date)
    return (
      <div className="tooltip">
        {event && <p className="tooltip-event">{t(`event.${event.key}`)}</p>}
        <p className="tooltip-title">
          {point.date === point.end
            ? fmt.date(point.date)
            : `${fmt.day(point.date)} – ${fmt.date(point.end)}`}
        </p>
        <p className="tooltip-row">
          <span className="key-line" aria-hidden="true" />
          {t('chart.thisPeriod')}
          <strong>{fmt.currency(point.revenue)}</strong>
        </p>
        {point.previous !== null && (
          <p className="tooltip-row">
            <span className="key-line dashed" aria-hidden="true" />
            {t('chart.previousPeriod')}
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
              {t('chart.previousPeriod')}
            </li>
          </ul>
        )}
      </div>
      <div role="img" aria-label={label} className="chart-plot">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={data}
            margin={{ top: 28, right: 12, bottom: 0, left: 4 }}
            onClick={(state) => {
              const point = data[Number(state?.activeIndex)]
              if (point) void navigate(ordersLink({ from: point.date, to: point.end }))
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
            <Area
              dataKey="revenue"
              type="monotone"
              stroke="var(--series-1)"
              strokeWidth={2.5}
              fill="url(#revenue-fill)"
              activeDot={{ r: 6, fill: 'var(--series-1)', stroke: 'var(--surface-ring)', strokeWidth: 2 }}
              {...motion}
            />
            {summary.events.map((e) => (
              <ReferenceLine
                key={e.date}
                x={e.bucket}
                stroke="var(--event)"
                strokeDasharray="2 4"
                label={eventLabel(
                  t(`event.${e.key}`),
                  data.findIndex((p) => p.date === e.bucket) > data.length * 0.7,
                )}
              />
            ))}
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
                    {t('chart.previousPeriod')}
                  </th>
                )}
                <th scope="col" className="num">
                  {t('col.orders')}
                </th>
              </tr>
            </thead>
            <tbody>
              {data.map((p) => (
                <tr key={p.date}>
                  <td>
                    <Link to={ordersLink({ from: p.date, to: p.end })}>{tick(p.date)}</Link>
                  </td>
                  <td className="num">{fmt.currency(p.revenue)}</td>
                  {hasPrevious && (
                    <td className="num">{p.previous === null ? '—' : fmt.currency(p.previous)}</td>
                  )}
                  <td className="num">{fmt.number(p.orders)}</td>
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
  const rows = summary.revenueByRegion
  const total = rows.reduce((sum, r) => sum + r.revenue, 0)
  const max = rows[0]?.revenue ?? 1
  return (
    <ul className="bars">
      {rows.map((r) => (
        <li key={r.region}>
          <Link className="bar-row" to={ordersLink({ region: r.region, from: summary.from, to: summary.to })}>
            <span className="bar-label">{t(`region.${r.region}`)}</span>
            <span className="bar-value">{fmt.compactCurrency(r.revenue)}</span>
            <span className="bar-share">{fmt.percent(r.revenue / total)}</span>
            <span className="bar-track" aria-hidden="true">
              <span className="bar-fill" style={{ inlineSize: `${(r.revenue / max) * 100}%` }} />
            </span>
            <span className="visually-hidden">, {t('chart.viewOrders')}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

interface Segment {
  key: string
  label: string
  value: number
  color: string
  icon?: ReactNode
}

/** One whole split into parts: a segmented bar plus a labelled legend (never color alone). */
function SegmentMix({ title, segments }: { title: string; segments: Segment[] }) {
  const { fmt } = useI18n()
  const total = segments.reduce((sum, s) => sum + s.value, 0) || 1
  return (
    <div className="mix">
      <h3>{title}</h3>
      <div className="segbar" aria-hidden="true">
        {segments.map((s) => (
          <span key={s.key} style={{ flexGrow: s.value, background: s.color }} />
        ))}
      </div>
      <ul className="seg-legend">
        {segments.map((s) => (
          <li key={s.key}>
            <span style={{ color: s.color, display: 'inline-flex' }}>
              {s.icon ?? <span className="badge-dot" style={{ background: s.color }} />}
            </span>
            <span>{s.label}</span>
            <span className="seg-value">{fmt.number(s.value)}</span>
            <span className="seg-share">{fmt.percent(s.value / total)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function StatusAndChannels({ summary }: { summary: Summary }) {
  const { t } = useI18n()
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
