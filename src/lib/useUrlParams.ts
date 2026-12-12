import { useCallback } from 'react'
import { useSearchParams } from 'react-router'

type Changes = Record<string, string | number | undefined>

/**
 * The URL is the single source of truth for filters, sorting and paging:
 * links can be shared and the back button works. Any filter change goes back to page 1.
 */
export function useUrlParams() {
  const [params, setParams] = useSearchParams()
  const update = useCallback(
    (changes: Changes) =>
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous)
          for (const [key, value] of Object.entries(changes)) {
            if (value === undefined || value === '') next.delete(key)
            else next.set(key, String(value))
          }
          if (!('page' in changes)) next.delete('page')
          return next
        },
        { replace: true },
      ),
    [setParams],
  )
  const clear = useCallback(
    (keep: string[] = []) => {
      setParams((previous) => {
        const next = new URLSearchParams()
        for (const key of keep) {
          const value = previous.get(key)
          if (value) next.set(key, value)
        }
        return next
      })
    },
    [setParams],
  )
  return { params, update, clear }
}
