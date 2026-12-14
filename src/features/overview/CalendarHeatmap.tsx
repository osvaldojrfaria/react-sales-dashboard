import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router'
import type { DayActivity } from '../../api/types'
import { useI18n } from '../../i18n/context'
import { canTransition } from '../../lib/motion'

const CELL = 13
const STEP = 16
const LEFT = 30
const TOP = 18

const quantile = (sorted: number[], q: number) => sorted[Math.floor((sorted.length - 1) * q)]
const isWeekend = (date: string) => [0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay())
const average = (days: DayActivity[]) => days.reduce((sum, d) => sum + d.orders, 0) / (days.length || 1)

/** One square per day, weeks as columns (Monday first). Data starts on a Monday. */
export function CalendarHeatmap({
  days,
  linkFor,
}: {
  days: DayActivity[]
  linkFor: (date: string) => string
}) {
  const { t, fmt, tag } = useI18n()
  const navigate = useNavigate()
  const [hovered, setHovered] = useState<number | null>(null)
  const plot = useRef<HTMLDivElement>(null)

  // On narrow screens the year scrolls sideways: start at the most recent weeks.
  useEffect(() => {
    if (plot.current) plot.current.scrollLeft = plot.current.scrollWidth
  }, [])
  const monthName = new Intl.DateTimeFormat(tag, { month: 'short', timeZone: 'UTC' })
  const weekdayName = new Intl.DateTimeFormat(tag, { weekday: 'short', timeZone: 'UTC' })

  const sorted = days.map((d) => d.orders).toSorted((a, b) => a - b)
  const thresholds = [0.25, 0.5, 0.75].map((q) => quantile(sorted, q))
  const level = (orders: number) => (orders === 0 ? 0 : 1 + thresholds.filter((v) => orders > v).length)
  const columns = Math.ceil(days.length / 7)
  const width = LEFT + columns * STEP
  const height = TOP + 7 * STEP
  const busiest = days.reduce((best, d) => (d.orders > best.orders ? d : best), days[0])
  const weekdays = average(days.filter((d) => !isWeekend(d.date)))
  const weekends = average(days.filter((d) => isWeekend(d.date)))
  const months = days.flatMap((d, i) =>
    i % 7 === 0 && (i === 0 || d.date.slice(5, 7) !== days[i - 7].date.slice(5, 7))
      ? [{ x: LEFT + (i / 7) * STEP, label: monthName.format(new Date(`${d.date}T00:00:00Z`)) }]
      : [],
  )
  const day = hovered === null ? null : days[hovered]

  return (
    <div className="heat">
      <dl className="heat-stats">
        <div>
          <dt>{t('heat.busiest')}</dt>
          <dd>{fmt.day(busiest.date)}</dd>
          <dd className="muted">{t('heat.orders', { orders: fmt.number(busiest.orders) })}</dd>
        </div>
        <div>
          <dt>{t('heat.weekdays')}</dt>
          <dd>{fmt.decimal(weekdays)}</dd>
          <dd className="muted">{t('heat.perDay')}</dd>
        </div>
        <div>
          <dt>{t('heat.weekends')}</dt>
          <dd>{fmt.decimal(weekends)}</dd>
          <dd className="muted">{t('heat.perDay')}</dd>
        </div>
      </dl>
      {/* Scrolls sideways on phones, so it must take keyboard focus. */}
      <div
        ref={plot}
        className="heat-plot"
        role="group"
        aria-label={t('heat.title')}
        tabIndex={0}
        onMouseLeave={() => setHovered(null)}
      >
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={t('heat.summary', {
            date: fmt.date(busiest.date),
            orders: fmt.number(busiest.orders),
          })}
        >
          {months.map((m) => (
            <text key={m.x} x={m.x} y={11} className="heat-axis">
              {m.label}
            </text>
          ))}
          {[0, 2, 4].map((row) => (
            <text key={row} x={0} y={TOP + row * STEP + 10} className="heat-axis">
              {weekdayName.format(new Date(Date.UTC(2024, 0, 1 + row)))}
            </text>
          ))}
          {days.map((d, i) => (
            <rect
              key={d.date}
              x={LEFT + Math.floor(i / 7) * STEP}
              y={TOP + (i % 7) * STEP}
              width={CELL}
              height={CELL}
              rx={3}
              className={`heat-cell heat-${level(d.orders)}${hovered === i ? ' is-active' : ''}`}
              style={{ '--c': Math.floor(i / 7) } as CSSProperties}
              onMouseEnter={() => setHovered(i)}
              onClick={() => void navigate(linkFor(d.date), { viewTransition: canTransition })}
            />
          ))}
        </svg>
        {day && hovered !== null && (
          <div
            className="tooltip heat-tooltip"
            aria-hidden="true"
            style={{
              left: `${((LEFT + Math.floor(hovered / 7) * STEP + CELL / 2) / width) * 100}%`,
              top: `${((TOP + (hovered % 7) * STEP) / height) * 100}%`,
            }}
          >
            <p className="tooltip-title">{fmt.date(day.date)}</p>
            <p className="tooltip-row">
              {t('col.orders')}
              <strong>{fmt.number(day.orders)}</strong>
            </p>
            <p className="tooltip-row">
              {t('kpi.revenue')}
              <strong>{fmt.currency(day.revenue)}</strong>
            </p>
          </div>
        )}
      </div>
      <div className="heat-foot">
        <div className="heat-legend" aria-hidden="true">
          {t('heat.less')}
          {[0, 1, 2, 3, 4].map((l) => (
            <span key={l} className={`heat-key heat-${l}`} />
          ))}
          {t('heat.more')}
        </div>
      </div>
    </div>
  )
}
