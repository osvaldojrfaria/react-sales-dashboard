import { ArrowLeft } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ApiError } from '../../api/client'
import { DATA_END } from '../../api/meta'
import { useCustomer } from '../../api/queries'
import type { OrderRow } from '../../api/types'
import { ActivityBadge } from '../../components/ActivityBadge'
import { AnimatedNumber } from '../../components/AnimatedNumber'
import { Avatar } from '../../components/Avatar'
import { DataTable } from '../../components/DataTable'
import { CATEGORY_ICON, CHANNEL_ICON } from '../../components/icons'
import { MonthBars } from '../../components/MonthBars'
import { SegmentMix } from '../../components/SegmentMix'
import { EmptyState, ErrorState, Loading } from '../../components/States'
import { StatusBadge } from '../../components/StatusBadge'
import { columnHelper, type Columns } from '../../components/table'
import { useI18n } from '../../i18n/context'
import { canTransition } from '../../lib/motion'

const column = columnHelper<OrderRow>()
/** Orders shown before "Show all": the history of a loyal customer runs to dozens. */
const FIRST_ORDERS = 12
const CATEGORY_COLOR = ['var(--slot-1)', 'var(--slot-2)', 'var(--slot-3)', 'var(--slot-4)', 'var(--slot-5)']

export default function CustomerPage() {
  const { t, fmt } = useI18n()
  const { customerId = '' } = useParams()
  const { data: customer, isPending, error, refetch } = useCustomer(customerId)
  const [showAll, setShowAll] = useState(false)

  const columns = useMemo<Columns<OrderRow>>(
    () => [
      column.accessor('id', {
        header: t('col.id'),
        cell: (c) => (
          <Link className="mono" to={`/orders/${c.row.original.id}`} viewTransition={canTransition}>
            {c.row.original.id}
          </Link>
        ),
        meta: { className: 'c-id' },
      }),
      column.accessor('date', {
        header: t('col.date'),
        cell: (c) => fmt.date(c.row.original.date),
        meta: { className: 'c-date' },
      }),
      column.accessor('channel', {
        header: t('col.channel'),
        cell: (c) => {
          const Icon = CHANNEL_ICON[c.row.original.channel]
          return (
            <span className="with-icon">
              <Icon size={15} aria-hidden />
              {t(`channel.${c.row.original.channel}`)}
            </span>
          )
        },
        meta: { className: 'c-channel' },
      }),
      column.accessor('status', {
        header: t('col.status'),
        cell: (c) => <StatusBadge status={c.row.original.status} />,
        meta: { className: 'c-status' },
      }),
      column.accessor('itemCount', { header: t('col.items'), meta: { numeric: true, className: 'c-items' } }),
      column.accessor('total', {
        header: t('col.total'),
        cell: (c) => fmt.currency(c.row.original.total),
        meta: { numeric: true, className: 'c-total' },
      }),
    ],
    [t, fmt],
  )

  return (
    <>
      <p className="back-row">
        <Link to="/customers" className="back-link" viewTransition={canTransition}>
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
          <section className="hero hero-compact" aria-labelledby="customer-title">
            <div className="hero-top">
              <div className="profile">
                <Avatar id={customer.id} name={customer.name} size="lg" morph />
                <div>
                  <p className="kicker">
                    {t(`segment.${customer.segment}`)} · {t(`region.${customer.region}`)}
                  </p>
                  <h1 className="headline" id="customer-title">
                    <span className="morph-name" style={{ viewTransitionName: `name-${customer.id}` }}>
                      {customer.name}
                    </span>
                  </h1>
                  <p className="hero-sub">
                    {customer.email} · {t('customer.since', { date: fmt.date(customer.since) })}
                  </p>
                </div>
              </div>
              <ActivityBadge activity={customer.activity} />
            </div>
            <div className="hero-grid">
              <dl className="hero-stats">
                <div>
                  <dt>{t('col.totalSpent')}</dt>
                  <dd>
                    <AnimatedNumber value={customer.totalSpent} format={fmt.currency} />
                  </dd>
                </div>
                <div>
                  <dt>{t('col.orders')}</dt>
                  <dd>
                    <AnimatedNumber value={customer.orders} format={fmt.number} />
                  </dd>
                </div>
                <div>
                  <dt>{t('kpi.avgOrderValue')}</dt>
                  <dd>
                    <AnimatedNumber value={customer.avgOrderValue} format={fmt.currency} />
                  </dd>
                </div>
                <div>
                  <dt>{t('col.lastOrder')}</dt>
                  <dd className="stat-text">
                    {customer.lastOrder ? fmt.ago(customer.lastOrder) : '—'}
                    {customer.lastOrder && <span>{fmt.date(customer.lastOrder)}</span>}
                  </dd>
                </div>
              </dl>
              <div className="hero-panel hero-panel-wide">
                <h2 className="mix-title">{t('customer.monthly')}</h2>
                <p className="panel-hint">
                  {t('customer.monthlyHint', {
                    best: (() => {
                      const best = customer.monthly.reduce((a, b) => (b.revenue > a.revenue ? b : a))
                      return `${fmt.month(best.month)} (${fmt.compactCurrency(best.revenue)})`
                    })(),
                  })}
                </p>
                <MonthBars
                  label={t('customer.monthly')}
                  months={customer.monthly.map((m) => ({ month: m.month, value: m.revenue }))}
                  describe={fmt.currency}
                  last={DATA_END}
                />
              </div>
              <div className="hero-panel">
                {customer.categories.length > 0 ? (
                  <SegmentMix
                    level={2}
                    title={t('customer.categories')}
                    format={fmt.compactCurrency}
                    segments={customer.categories.map(({ category, revenue }, i) => {
                      const Icon = CATEGORY_ICON[category]
                      return {
                        key: category,
                        label: t(`category.${category}`),
                        value: revenue,
                        color: CATEGORY_COLOR[i],
                        icon: <Icon size={16} aria-hidden />,
                      }
                    })}
                  />
                ) : (
                  <h2 className="mix-title">{t('customer.categories')}</h2>
                )}
              </div>
            </div>
          </section>
          <div className="card history">
            <div className="card-head">
              <h2>{t('customer.history')}</h2>
              <span className="muted">
                {t('orders.count', { count: fmt.number(customer.history.length) })}
              </span>
            </div>
            {customer.history.length === 0 ? (
              <EmptyState message={t('customer.noOrders')} />
            ) : (
              <DataTable
                caption={t('customer.history')}
                columns={columns}
                data={showAll ? customer.history : customer.history.slice(0, FIRST_ORDERS)}
                getRowId={(row) => row.id}
                rowLink={(row) => `/orders/${row.id}`}
                className="cards-on-phone"
              />
            )}
            {!showAll && customer.history.length > FIRST_ORDERS && (
              <button type="button" className="button show-all" onClick={() => setShowAll(true)}>
                {t('customer.showAll', { count: fmt.number(customer.history.length) })}
              </button>
            )}
          </div>
        </>
      )}
    </>
  )
}
