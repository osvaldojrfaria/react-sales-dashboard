import { keepPreviousData, QueryClient, useQuery } from '@tanstack/react-query'
import { api, ApiError } from './client'
import type { CustomerQuery, OrderQuery } from './query'
import type { Period } from './types'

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

export const useSummary = (period: Period) =>
  useQuery({
    queryKey: ['summary', period],
    queryFn: ({ signal }) => api.summary(period)(signal),
    placeholderData: keepPreviousData,
  })

export const useOrders = (query: OrderQuery) =>
  useQuery({
    queryKey: ['orders', query],
    queryFn: ({ signal }) => api.orders(query)(signal),
    placeholderData: keepPreviousData,
  })

export const useOrder = (id: string) =>
  useQuery({ queryKey: ['order', id], queryFn: ({ signal }) => api.order(id)(signal) })

export const useCustomers = (query: CustomerQuery) =>
  useQuery({
    queryKey: ['customers', query],
    queryFn: ({ signal }) => api.customers(query)(signal),
    placeholderData: keepPreviousData,
  })

export const useCustomer = (id: string) =>
  useQuery({ queryKey: ['customer', id], queryFn: ({ signal }) => api.customer(id)(signal) })
