import { delay, http, HttpResponse } from 'msw'
import { parseCustomerQuery, parseOrderQuery, parseOverviewQuery } from '../api/query'
import type { Db } from './db'

export interface Latency {
  min: number
  max: number
}

const notFound = (detail: string) =>
  HttpResponse.json({ title: 'Not Found', status: 404, detail }, { status: 404 })

/** Mock REST API. Same handlers in the browser (service worker) and in tests (Node). */
export function createHandlers(db: Db, latency: Latency = { min: 0, max: 0 }) {
  const wait = () =>
    latency.max > 0 ? delay(latency.min + Math.random() * (latency.max - latency.min)) : undefined
  const params = (request: Request) => new URL(request.url).searchParams

  return [
    http.get('/api/summary', async ({ request }) => {
      await wait()
      return HttpResponse.json(db.summary(parseOverviewQuery(params(request))))
    }),
    http.get('/api/orders', async ({ request }) => {
      await wait()
      return HttpResponse.json(db.listOrders(parseOrderQuery(params(request))))
    }),
    http.get('/api/orders/export', async ({ request }) => {
      await wait()
      return new HttpResponse(db.exportOrders(parseOrderQuery(params(request))), {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="orders.csv"',
        },
      })
    }),
    http.get('/api/orders/:id', async ({ params: { id } }) => {
      await wait()
      const order = db.getOrder(String(id))
      return order ? HttpResponse.json(order) : notFound(`Order ${String(id)} does not exist.`)
    }),
    http.get('/api/customers', async ({ request }) => {
      await wait()
      return HttpResponse.json(db.listCustomers(parseCustomerQuery(params(request))))
    }),
    http.get('/api/customers/:id', async ({ params: { id } }) => {
      await wait()
      const customer = db.getCustomer(String(id))
      return customer ? HttpResponse.json(customer) : notFound(`Customer ${String(id)} does not exist.`)
    }),
  ]
}
