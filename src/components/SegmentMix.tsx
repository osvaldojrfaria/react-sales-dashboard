import type { ReactNode } from 'react'
import { useI18n } from '../i18n/context'

export interface Segment {
  key: string
  label: string
  value: number
  color: string
  icon?: ReactNode
}

/** One whole split into parts: a segmented bar plus a labelled legend (never color alone). */
export function SegmentMix({
  title,
  segments,
  selected,
  onSelect,
  level = 3,
  format,
}: {
  title: string
  segments: Segment[]
  selected?: string
  onSelect?: (key: string) => void
  level?: 2 | 3
  format?: (value: number) => string
}) {
  const { fmt } = useI18n()
  const Heading = level === 2 ? 'h2' : 'h3'
  const total = segments.reduce((sum, s) => sum + s.value, 0) || 1
  return (
    <div className={`mix${selected ? ' has-selection' : ''}`}>
      <Heading className="mix-title">{title}</Heading>
      <div className="segbar" aria-hidden="true">
        {segments.map((s) => (
          <span
            key={s.key}
            className={s.key === selected ? 'is-selected' : undefined}
            style={{ flexGrow: s.value, background: s.color }}
          />
        ))}
      </div>
      <ul className="seg-legend">
        {segments.map((s) => {
          const content = (
            <>
              <span style={{ color: s.color, display: 'inline-flex' }}>
                {s.icon ?? <span className="badge-dot" style={{ background: s.color }} />}
              </span>
              <span>{s.label}</span>
              <span className="seg-value">{(format ?? fmt.number)(s.value)}</span>
              <span className="seg-share">{fmt.percent(s.value / total)}</span>
            </>
          )
          return (
            <li key={s.key}>
              {onSelect ? (
                <button
                  type="button"
                  className="seg-row"
                  aria-pressed={s.key === selected}
                  onClick={() => onSelect(s.key)}
                >
                  {content}
                </button>
              ) : (
                <span className="seg-row">{content}</span>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
