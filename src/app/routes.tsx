import { lazy } from 'react'
import type { RouteObject } from 'react-router'
import AppLayout from './AppLayout'
import NotFound from './NotFound'
import RouteError from './RouteError'

// Each page is its own chunk: the first screen loads only what it shows.
const pages = {
  overview: () => import('../features/overview/OverviewPage'),
  orders: () => import('../features/orders/OrdersPage'),
  order: () => import('../features/orders/OrderDrawer'),
  customers: () => import('../features/customers/CustomersPage'),
  customer: () => import('../features/customers/CustomerPage'),
}
const OverviewPage = lazy(pages.overview)
const OrdersPage = lazy(pages.orders)
const OrderDrawer = lazy(pages.order)
const CustomersPage = lazy(pages.customers)
const CustomerPage = lazy(pages.customer)

/** Fetches the other pages' code once the browser is idle, so moving between pages never waits for it. */
export function preloadPages() {
  const load = () => Object.values(pages).forEach((page) => page().catch(() => {})) // offline: the page itself reports it
  if ('requestIdleCallback' in window) requestIdleCallback(load, { timeout: 3000 })
  else setTimeout(load, 1500)
}

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <AppLayout />,
    errorElement: <RouteError />,
    children: [
      {
        // A page that crashes shows an error inside the layout; navigation keeps working.
        errorElement: <RouteError />,
        children: [
          { index: true, element: <OverviewPage /> },
          {
            path: 'orders',
            element: <OrdersPage />,
            children: [{ path: ':orderId', element: <OrderDrawer /> }],
          },
          { path: 'customers', element: <CustomersPage /> },
          { path: 'customers/:customerId', element: <CustomerPage /> },
          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
]
