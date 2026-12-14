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

/**
 * Whether page changes can animate with the View Transitions API. Links and navigations pass it
 * to React Router; without the API (Firefox before 144, tests) navigation simply happens at once.
 */
export const canTransition =
  typeof document !== 'undefined' && typeof document.startViewTransition === 'function'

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
      // The frame's timestamp can be a little older than `start`: clamp, or the first frame dips below zero.
      const progress = Math.min(1, Math.max(0, (now - start) / duration))
      const next = origin + (value - origin) * easeOut(progress)
      from.current = next
      setShown(next)
      if (progress < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [value, duration, reduced])

  return reduced ? value : shown
}
