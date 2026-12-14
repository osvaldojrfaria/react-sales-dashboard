import { toParams, type CustomerQuery, type OrderQuery, type OverviewQuery } from './query'
import type { CustomerDetail, CustomerPage, OrderDetail, OrderPage, Summary } from './types'

export class ApiError extends Error {
  readonly status: number

  constructor(status: number) {
    super(`Request failed with status ${status}`)
    this.name = 'ApiError'
    this.status = status
  }
}

let backend: Promise<unknown> = Promise.resolve()

/** Requests wait for this promise: the page can render while the mock API is still starting. */
export const waitForBackend = (ready: Promise<unknown>) => {
  backend = ready
}

async function request(path: string, query: object = {}, signal?: AbortSignal): Promise<Response> {
  await backend
  const url = new URL(`/api/${path}`, window.location.origin)
  url.search = toParams(query).toString()
  const response = await fetch(url, { signal, headers: { Accept: 'application/json' } })
  if (!response.ok) throw new ApiError(response.status)
  return response
}

const json =
  <T>(path: string, query?: object) =>
  (signal?: AbortSignal): Promise<T> =>
    request(path, query, signal).then((r) => r.json() as Promise<T>)

export const api = {
  summary: (query: OverviewQuery) => json<Summary>('summary', query),
  orders: (query: OrderQuery) => json<OrderPage>('orders', query),
  order: (id: string) => json<OrderDetail>(`orders/${encodeURIComponent(id)}`),
  customers: (query: CustomerQuery) => json<CustomerPage>('customers', query),
  customer: (id: string) => json<CustomerDetail>(`customers/${encodeURIComponent(id)}`),
  exportOrders: ({ page: _page, size: _size, ...filters }: OrderQuery): Promise<string> =>
    request('orders/export', filters).then((r) => r.text()),
}
