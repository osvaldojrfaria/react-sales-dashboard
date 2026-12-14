import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

/** Whether a media query matches; `fallback` when there is no way to tell (tests, old browsers). */
export function useMediaQuery(query: string, fallback = false): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window.matchMedia !== 'function') return () => {}
      const media = window.matchMedia(query)
      media.addEventListener('change', onChange)
      return () => media.removeEventListener('change', onChange)
    },
    () => (typeof window.matchMedia === 'function' ? window.matchMedia(query).matches : fallback),
    () => fallback,
  )
}

/** True when the system asks for less motion, or when there is no way to tell. */
export const usePrefersReducedMotion = (): boolean => useMediaQuery('(prefers-reduced-motion: reduce)', true)

const easeOut = (t: number) => 1 - (1 - t) ** 3

/** Counts from the value shown before (0 on first render) to `value`. Instant when motion is reduced. */
export function useCountUp(value: number, duration = 900): number {
  const reduced = usePrefersReducedMotion()
  const [shown, setShown] = useState(reduced ? value : 0)
  const from = useRef(shown)

  useEffect(() => {
    if (reduced) {
      from.current = value
      return
    }
    const start = performance.now()
    const origin = from.current
    let frame = requestAnimationFrame(function step(now) {
      const progress = Math.min(1, (now - start) / duration)
      const next = origin + (value - origin) * easeOut(progress)
      from.current = next
      setShown(next)
      if (progress < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [value, duration, reduced])

  return reduced ? value : shown
}
