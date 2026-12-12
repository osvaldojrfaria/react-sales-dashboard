import { ArrowLeft } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useParams } from 'react-router'
import { ApiError } from '../../api/client'
import { useCustomer } from '../../api/queries'
import type { OrderRow } from '../../api/types'
import { DataTable } from '../../components/DataTable'
import { columnHelper, type Columns } from '../../components/table'
import { EmptyState, ErrorState, Loading } from '../../components/States'
import { StatusBadge } from '../../components/StatusBadge'
import { useI18n } from '../../i18n/context'

const column = columnHelper<OrderRow>()

export default function CustomerPage() {
  const { t, fmt } = useI18n()
  const { customerId = '' } = useParams()
  const { data: customer, isPending, error, refetch } = useCustomer(customerId)

  const columns = useMemo<Columns<OrderRow>>(
    () => [
      column.accessor('id', {
        header: t('col.id'),
        cell: (c) => <Link to={`/orders/${c.row.original.id}`}>{c.row.original.id}</Link>,
      }),
      column.accessor('date', { header: t('col.date'), cell: (c) => fmt.date(c.row.original.date) }),
      column.accessor('status', {
        header: t('col.status'),
        cell: (c) => <StatusBadge status={c.row.original.status} />,
      }),
      column.accessor('itemCount', { header: t('col.items'), meta: { numeric: true } }),
      column.accessor('total', {
        header: t('col.total'),
        cell: (c) => fmt.currency(c.row.original.total),
        meta: { numeric: true },
      }),
    ],
    [t, fmt],
  )

  return (
    <>
      <p>
        <Link to="/customers" className="back-link">
          <ArrowLeft size={16} aria-hidden />
          {t('customer.back')}
        </Link>
      </p>
      {isPending ? (
        <Loading rows={4} />
      ) : error ? (
        <>
          <h1>{t('customers.title')}</h1>
          {error instanceof ApiError && error.status === 404 ? (
            <ErrorState message={t('customer.notFound')} />
          ) : (
            <ErrorState onRetry={() => void refetch()} />
          )}
        </>
      ) : (
        <>
          <title>{`${customer.name} · ${t('app.name')}`}</title>
          <div className="page-header">
            <div>
              <h1>{customer.name}</h1>
              <p className="muted">
                {customer.email} · {t(`region.${customer.region}`)} · {t(`segment.${customer.segment}`)} ·{' '}
                {t('customer.since', { date: fmt.date(customer.since) })}
              </p>
            </div>
          </div>
          <dl className="kpi-grid">
            {(
              [
                [t('col.orders'), fmt.number(customer.orders)],
                [t('col.totalSpent'), fmt.currency(customer.totalSpent)],
                [t('kpi.avgOrderValue'), fmt.currency(customer.avgOrderValue)],
                [t('col.lastOrder'), customer.lastOrder ? fmt.date(customer.lastOrder) : '—'],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="card kpi">
                <dt className="kpi-label">{label}</dt>
                <dd className="kpi-value">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="card">
            <h2>{t('customer.history')}</h2>
            {customer.history.length === 0 ? (
              <EmptyState message={t('customer.noOrders')} />
            ) : (
              <DataTable
                caption={t('customer.history')}
                columns={columns}
                data={customer.history}
                getRowId={(row) => row.id}
              />
            )}
          </div>
        </>
      )}
    </>
  )
}
