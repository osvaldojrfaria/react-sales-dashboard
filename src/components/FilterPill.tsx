import { ChevronDown } from 'lucide-react'
import { useId } from 'react'

/** A compact select that reads as a pill: "Region  All ▾". Highlighted when it filters something. */
export function FilterPill(props: {
  label: string
  value: string
  options: readonly (readonly [string, string])[]
  onChange: (value: string) => void
}) {
  const id = useId()
  return (
    <span className={`filter-pill${props.value ? ' is-active' : ''}`}>
      <label htmlFor={id}>{props.label}</label>
      <select id={id} value={props.value} onChange={(e) => props.onChange(e.target.value)}>
        {props.options.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <ChevronDown size={14} aria-hidden className="filter-chevron" />
    </span>
  )
}
