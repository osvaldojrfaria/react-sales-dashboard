import { parseOverviewQuery, toParams } from '../../api/query'
import type { Summary } from '../../api/types'
import { useUrlParams } from '../../lib/useUrlParams'

export type FilterKey = 'region' | 'channel'

/** The overview's state lives in the URL: the period plus the cross-filters set by clicking the charts. */
export function useOverviewQuery() {
  const { params, update } = useUrlParams()
  const query = parseOverviewQuery(params)
  const toggle = (key: FilterKey, value: string) =>
    update({ [key]: query[key] === value ? undefined : value })
  return { query, update, toggle }
}

/** Link to the orders behind a slice of the overview, keeping its filters. */
export const ordersLink = (summary: Summary, range: { from: string; to: string }) =>
  `/orders?${toParams({ ...range, ...summary.filters })}`
