import { CalendarRange } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { DATA_END, DATA_START } from '../../api/meta'
import { useI18n } from '../../i18n/context'

interface Props {
  /** Whether a custom range is the current period. */
  active: boolean
  from: string
  to: string
  onApply: (range: { from: string; to: string }) => void
}

/** "Custom" button of the period switch: opens a small form with two dates. */
export function RangePicker({ active, from, to, onApply }: Props) {
  const { t, fmt } = useI18n()
  const [open, setOpen] = useState(false)
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    root.current?.querySelector('input')?.focus()
    // A click anywhere else closes the panel, like a menu.
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  const close = () => {
    setOpen(false)
    button.current?.focus()
  }

  return (
    <div className="range-picker" ref={root}>
      <button
        ref={button}
        type="button"
        className={`range-toggle${active ? ' is-active' : ''}`}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        <CalendarRange size={16} aria-hidden />
        {t('period.custom')}
      </button>
      {open && (
        <form
          id={id}
          className="range-panel"
          aria-label={t('range.title')}
          onKeyDown={(event) => {
            if (event.key === 'Escape') close()
          }}
          onSubmit={(event) => {
            event.preventDefault()
            const data = new FormData(event.currentTarget)
            const a = String(data.get('from'))
            const b = String(data.get('to'))
            onApply(a <= b ? { from: a, to: b } : { from: b, to: a })
            close()
          }}
        >
          <p className="range-title">{t('range.title')}</p>
          <div className="range-fields">
            <label className="field">
              {t('range.from')}
              <input type="date" name="from" defaultValue={from} min={DATA_START} max={DATA_END} required />
            </label>
            <label className="field">
              {t('range.to')}
              <input type="date" name="to" defaultValue={to} min={DATA_START} max={DATA_END} required />
            </label>
          </div>
          <p className="range-hint">
            {t('range.hint', { from: fmt.date(DATA_START), to: fmt.date(DATA_END) })}
          </p>
          <button type="submit" className="button button-light">
            {t('range.apply')}
          </button>
        </form>
      )}
    </div>
  )
}
