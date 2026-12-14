import { useI18n } from '../i18n/context'
import { addDays, addMonths } from '../lib/dates'

interface Month {
  month: string
  value: number
}

const monthEnd = (month: string, last: string) => {
  const end = addDays(addMonths(month, 1), -1)
  return end > last ? last : end
}

/**
 * One bar per month, read as a list. With `onSelect`, clicking a bar filters to its month and
 * months outside the chosen dates fade out. The bars are too narrow for touch-size targets,
 * so they are a mouse shortcut: keyboards and screen readers use the date fields, which do the same.
 */
export function MonthBars({
  label,
  months,
  describe,
  from,
  to,
  last,
  onSelect,
}: {
  label: string
  months: Month[]
  /** What a screen reader hears for a bar, after the month name. */
  describe: (value: number) => string
  from?: string
  to?: string
  /** Last day of data: the final month ends there. */
  last: string
  onSelect?: (range: { from?: string; to?: string }) => void
}) {
  const { fmt, tag } = useI18n()
  const name = new Intl.DateTimeFormat(tag, { month: 'long', year: 'numeric', timeZone: 'UTC' })
  const max = Math.max(1, ...months.map((m) => m.value))
  return (
    <ol className={`month-bars${onSelect ? ' is-interactive' : ''}`} aria-label={label}>
      {months.map((m, i) => {
        const end = monthEnd(m.month, last)
        const picked = from === m.month && to === end
        const inRange = (!from || end >= from) && (!to || m.month <= to)
        const bar = (
          <>
            <span className="month-bar" style={{ blockSize: `${(m.value / max) * 100}%` }} />
            <span className="visually-hidden">
              {name.format(new Date(`${m.month}T00:00:00Z`))}: {describe(m.value)}
            </span>
          </>
        )
        return (
          <li key={m.month} className={inRange ? undefined : 'is-out'}>
            {onSelect ? (
              <span
                className={`month-slot is-clickable${picked ? ' is-picked' : ''}`}
                data-month={m.month}
                onClick={() => onSelect(picked ? {} : { from: m.month, to: end })}
              >
                {bar}
              </span>
            ) : (
              <span className="month-slot">{bar}</span>
            )}
            {i % 3 === 0 && (
              // Every third month; on phones only every sixth.
              <span className={`month-tick${i % 6 ? ' is-minor' : ''}`} aria-hidden="true">
                {fmt.month(m.month)}
              </span>
            )}
          </li>
        )
      })}
    </ol>
  )
}
