import { isIsoDate } from '../lib/dates'
import {
  ACTIVITIES,
  CHANNELS,
  ORDER_STATUSES,
  PERIODS,
  REGIONS,
  SEGMENTS,
  type Activity,
  type Channel,
  type OrderStatus,
  type OverviewFilters,
  type Period,
  type Region,
  type Segment,
  type SortDir,
} from './types'

/**
 * One parser for both sides: the page reads its state from the URL with it,
 * and the mock API reads the request with it. Unknown values fall back to defaults.
 */
export const PAGE_SIZES = [10, 25, 50, 100] as const

export const ORDER_SORT_KEYS = ['id', 'date', 'customerName', 'region', 'status', 'total'] as const
export type OrderSortKey = (typeof ORDER_SORT_KEYS)[number]

export const CUSTOMER_SORT_KEYS = ['name', 'region', 'orders', 'totalSpent', 'lastOrder'] as const
export type CustomerSortKey = (typeof CUSTOMER_SORT_KEYS)[number]

interface ListQuery<TSort extends string> {
  page: number
  size: number
  sort: TSort
  dir: SortDir
  q: string
  region?: Region
}

export interface OrderQuery extends ListQuery<OrderSortKey> {
  status?: OrderStatus
  channel?: Channel
  from?: string
  to?: string
}

export interface CustomerQuery extends ListQuery<CustomerSortKey> {
  segment?: Segment
  activity?: Activity
}

export const DEFAULT_PERIOD: Period = '13w'

export function oneOf<T extends string>(list: readonly T[], value: string | null): T | undefined {
  return list.find((item) => item === value)
}

function positiveInt(value: string | null): number | undefined {
  const n = Number(value)
  return Number.isInteger(n) && n > 0 ? n : undefined
}

function date(value: string | null): string | undefined {
  return value && isIsoDate(value) ? value : undefined
}

function listQuery<TSort extends string>(
  params: URLSearchParams,
  sortKeys: readonly TSort[],
  defaultSort: TSort,
  defaultDir: SortDir,
): ListQuery<TSort> {
  const size = positiveInt(params.get('size'))
  return {
    page: positiveInt(params.get('page')) ?? 1,
    size: PAGE_SIZES.find((s) => s === size) ?? 25,
    sort: oneOf(sortKeys, params.get('sort')) ?? defaultSort,
    dir: oneOf(['asc', 'desc'], params.get('dir')) ?? defaultDir,
    q: params.get('q')?.trim().slice(0, 100) ?? '',
    region: oneOf(REGIONS, params.get('region')),
  }
}

export function parseOrderQuery(params: URLSearchParams): OrderQuery {
  return {
    ...listQuery(params, ORDER_SORT_KEYS, 'date', 'desc'),
    status: oneOf(ORDER_STATUSES, params.get('status')),
    channel: oneOf(CHANNELS, params.get('channel')),
    from: date(params.get('from')),
    to: date(params.get('to')),
  }
}

export function parseCustomerQuery(params: URLSearchParams): CustomerQuery {
  return {
    ...listQuery(params, CUSTOMER_SORT_KEYS, 'totalSpent', 'desc'),
    segment: oneOf(SEGMENTS, params.get('segment')),
    activity: oneOf(ACTIVITIES, params.get('activity')),
  }
}

export function parsePeriod(params: URLSearchParams): Period {
  return oneOf(PERIODS, params.get('period')) ?? DEFAULT_PERIOD
}

export interface OverviewQuery extends OverviewFilters {
  period: Period
}

export function parseOverviewQuery(params: URLSearchParams): OverviewQuery {
  return {
    period: parsePeriod(params),
    region: oneOf(REGIONS, params.get('region')),
    channel: oneOf(CHANNELS, params.get('channel')),
  }
}

export function toParams(query: object): URLSearchParams {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  return params
}
