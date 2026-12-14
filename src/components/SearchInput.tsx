import { Search } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'

interface Props {
  label: string
  placeholder: string
  value: string
  onCommit: (value: string) => void
  delay?: number
  /** Toolbar look: magnifier icon, label kept for screen readers only. */
  compact?: boolean
}

/** Text field that commits (to the URL) only after the user stops typing. */
export function SearchInput({ label, placeholder, value, onCommit, delay = 300, compact }: Props) {
  const id = useId()
  const [text, setText] = useState(value)
  const [committed, setCommitted] = useState(value)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  // The URL changed from outside (clear filters, back button): show it.
  if (value !== committed) {
    setCommitted(value)
    setText(value)
  }

  useEffect(() => () => clearTimeout(timer.current), [])

  return (
    <div className={compact ? 'search-field' : 'field field-grow'}>
      <label htmlFor={id} className={compact ? 'visually-hidden' : undefined}>
        {label}
      </label>
      {compact && <Search size={16} aria-hidden className="search-icon" />}
      <input
        id={id}
        type="search"
        value={text}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e) => {
          const next = e.target.value
          setText(next)
          clearTimeout(timer.current)
          timer.current = setTimeout(() => onCommit(next.trim()), delay)
        }}
      />
    </div>
  )
}
