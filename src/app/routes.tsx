import { lazy } from 'react'
import type { RouteObject } from 'react-router'
import AppLayout from './AppLayout'
import NotFound from './NotFound'
import RouteError from './RouteError'

// Each page is its own chunk: the chart library loads only on the overview.
const OverviewPage = lazy(() => import('../features/overview/OverviewPage'))
const OrdersPage = lazy(() => import('../features/orders/OrdersPage'))
const OrderDrawer = lazy(() => import('../features/orders/OrderDrawer'))
const CustomersPage = lazy(() => import('../features/customers/CustomersPage'))
const CustomerPage = lazy(() => import('../features/customers/CustomerPage'))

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
