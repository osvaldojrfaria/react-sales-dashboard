import { keepPreviousData, QueryClient, queryOptions, useQuery } from '@tanstack/react-query'
import { api, ApiError } from './client'
import type { CustomerQuery, OrderQuery, OverviewQuery } from './query'

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        refetchOnWindowFocus: false,
        // A 404 will not fix itself: don't retry it.
        retry: (failures, error) => !(error instanceof ApiError && error.status === 404) && failures < 2,
      },
    },
  })
}

export const useSummary = (query: OverviewQuery) =>
  useQuery({
    queryKey: ['summary', query],
    queryFn: ({ signal }) => api.summary(query)(signal),
    placeholderData: keepPreviousData,
  })

export const useOrders = (query: OrderQuery) =>
  useQuery({
    queryKey: ['orders', query],
    queryFn: ({ signal }) => api.orders(query)(signal),
    placeholderData: keepPreviousData,
  })

/** Shared by the hook and by prefetching on hover, so both fill the same cache entry. */
export const orderQuery = (id: string) =>
  queryOptions({ queryKey: ['order', id], queryFn: ({ signal }) => api.order(id)(signal) })

export const useOrder = (id: string) => useQuery(orderQuery(id))

export const useCustomers = (query: CustomerQuery) =>
  useQuery({
    queryKey: ['customers', query],
    queryFn: ({ signal }) => api.customers(query)(signal),
    placeholderData: keepPreviousData,
  })

export const customerQuery = (id: string) =>
  queryOptions({ queryKey: ['customer', id], queryFn: ({ signal }) => api.customer(id)(signal) })

export const useCustomer = (id: string) => useQuery(customerQuery(id))
