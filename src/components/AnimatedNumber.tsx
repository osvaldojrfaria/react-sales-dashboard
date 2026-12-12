import { useCountUp } from '../lib/motion'

/** A number that counts up to its value; shows the exact value when it lands. */
export function AnimatedNumber({ value, format }: { value: number; format: (value: number) => string }) {
  const shown = useCountUp(value)
  return <>{format(shown === value ? value : shown)}</>
}
