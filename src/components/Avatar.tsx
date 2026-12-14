const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((word) => word[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

/** Same person, same color: the hue comes from the id. */
const tone = (key: string) => [...key].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 6

/** Initials in a tinted circle. Decorative: the name is always written next to it. */
export function Avatar({
  id,
  name,
  size = 'sm',
  morph = false,
}: {
  id: string
  name: string
  size?: 'sm' | 'lg'
  /** Morph between the list and the profile when navigating (one avatar per person on the page). */
  morph?: boolean
}) {
  return (
    <span
      className={`avatar avatar-${size} tone-${tone(id)}`}
      aria-hidden="true"
      style={morph ? { viewTransitionName: `avatar-${id}` } : undefined}
    >
      {initials(name)}
    </span>
  )
}
