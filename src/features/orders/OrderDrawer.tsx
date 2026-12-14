import { ChevronLeft, ChevronRight, CircleCheck, CircleX, Link2, PackageCheck, Truck } from 'lucide-react'
import { useCallback } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { ApiError } from '../../api/client'
import { parseOrderQuery } from '../../api/query'
import { useCustomer, useOrder, useOrders } from '../../api/queries'
import type { OrderDetail, OrderStep } from '../../api/types'
import { ActivityBadge } from '../../components/ActivityBadge'
import { Avatar } from '../../components/Avatar'
import { Drawer } from '../../components/Drawer'
import { CATEGORY_ICON, CHANNEL_ICON } from '../../components/icons'
import { ErrorState, Loading } from '../../components/States'
import { StatusBadge } from '../../components/StatusBadge'
import { useI18n } from '../../i18n/context'
import { useToast } from '../../toast/context'
import { canTransition } from '../../lib/motion'

const STEP_ICON = { placed: CircleCheck, shipped: Truck, delivered: PackageCheck, cancelled: CircleX }

/** Every step the order went through, then the ones still ahead (without a date). */
function Timeline({ order }: { order: OrderDetail }) {
  const { t, fmt } = useI18n()
  const done = order.timeline
  const ahead: OrderStep['step'][] =
    order.status === 'cancelled'
      ? []
      : (['shipped', 'delivered'] as const).filter((step) => !done.some((d) => d.step === step))
  return (
    <ol className="timeline" aria-label={t('order.timeline')}>
      {done.map(({ step, date }) => {
        const Icon = STEP_ICON[step]
        return (
          <li key={step} className={`is-done is-${step}`}>
            <span className="timeline-icon" aria-hidden="true">
              <Icon size={16} />
            </span>
            <span className="timeline-label">{t(`order.step.${step}`)}</span>
            <span className="timeline-date">{fmt.date(date)}</span>
          </li>
        )
      })}
      {ahead.map((step) => {
        const Icon = STEP_ICON[step]
        return (
          <li key={step} className="is-ahead">
            <span className="timeline-icon" aria-hidden="true">
              <Icon size={16} />
            </span>
            <span className="timeline-label">{t(`order.step.${step}`)}</span>
            <span className="timeline-date">{t('order.pending')}</span>
          </li>
        )
      })}
    </ol>
  )
}

function CustomerCard({ id, name }: { id: string; name: string }) {
  const { t, fmt } = useI18n()
  const { data } = useCustomer(id)
  return (
    <section className="mini-card" aria-label={t('col.customer')}>
      <Avatar id={id} name={name} size="lg" />
      <div>
        <Link to={`/customers/${id}`} className="mini-card-title" viewTransition={canTransition}>
          {name}
        </Link>
        <p className="muted">
          {data
            ? t('order.customerSummary', {
                orders: fmt.number(data.orders),
                spent: fmt.compactCurrency(data.totalSpent),
              })
            : ' '}
        </p>
      </div>
      {data && <ActivityBadge activity={data.activity} />}
    </section>
  )
}

export default function OrderDrawer() {
  const { t, fmt } = useI18n()
  const { orderId = '' } = useParams()
  const { search } = useLocation()
  const navigate = useNavigate()
  const notify = useToast()
  const close = useCallback(
    () => void navigate({ pathname: '/orders', search }, { viewTransition: canTransition }),
    [navigate, search],
  )
  const { data: order, isPending, error, refetch } = useOrder(orderId)
  // The list behind the panel is already cached: step through it without leaving the panel.
  const { data: list } = useOrders(parseOrderQuery(new URLSearchParams(search)))
  const index = list?.items.findIndex((o) => o.id === orderId) ?? -1
  const sibling = (offset: number) => (index >= 0 ? list?.items[index + offset] : undefined)
  const previous = sibling(-1)
  const next = sibling(1)
  const go = (id: string) => void navigate({ pathname: `/orders/${id}`, search }, { replace: true })

  return (
    <Drawer title={t('order.title', { id: orderId })} onClose={close}>
      {isPending ? (
        <Loading rows={3} />
      ) : error ? (
        error instanceof ApiError && error.status === 404 ? (
          <ErrorState message={t('order.notFound')} />
        ) : (
          <ErrorState onRetry={() => void refetch()} />
        )
      ) : (
        <>
          <div className="order-head">
            <StatusBadge status={order.status} />
            <p className="order-total" style={{ viewTransitionName: 'order-total' }}>
              {fmt.currency(order.total)}
            </p>
            <p className="muted">
              {t('order.summary', {
                date: fmt.date(order.date),
                items: t(order.items.length === 1 ? 'order.oneItem' : 'order.manyItems', {
                  n: fmt.number(order.items.length),
                }),
              })}
            </p>
            <p className="order-tags">
              {(() => {
                const Icon = CHANNEL_ICON[order.channel]
                return (
                  <span className="tag">
                    <Icon size={14} aria-hidden />
                    {t(`channel.${order.channel}`)}
                  </span>
                )
              })()}
              <span className="tag">{t(`region.${order.region}`)}</span>
            </p>
          </div>

          <h3>{t('order.timeline')}</h3>
          <Timeline order={order} />

          <CustomerCard id={order.customerId} name={order.customerName} />

          <h3>{t('order.items')}</h3>
          <ul className="line-items">
            {order.items.map((item) => {
              const Icon = CATEGORY_ICON[item.category]
              return (
                <li key={item.productId}>
                  <span className="product-icon" aria-hidden="true">
                    <Icon size={18} />
                  </span>
                  <span className="line-name">{item.productName}</span>
                  <span className="line-qty">
                    {fmt.number(item.quantity)} × {fmt.currency(item.unitPrice)}
                  </span>
                  <span className="line-total">{fmt.currency(item.quantity * item.unitPrice)}</span>
                </li>
              )
            })}
          </ul>
          <p className="line-sum">
            <span>{t('col.total')}</span>
            <strong>{fmt.currency(order.total)}</strong>
          </p>

          <div className="drawer-actions">
            <button
              type="button"
              className="button"
              onClick={() =>
                void navigator.clipboard
                  ?.writeText(window.location.href)
                  .then(() => notify('success', t('order.copied')))
              }
            >
              <Link2 size={16} aria-hidden />
              {t('order.copy')}
            </button>
            <span className="drawer-nav">
              <button
                type="button"
                className="icon-button"
                disabled={!previous}
                onClick={() => previous && go(previous.id)}
              >
                <ChevronLeft size={18} aria-hidden />
                <span className="visually-hidden">{t('order.previous')}</span>
              </button>
              <button
                type="button"
                className="icon-button"
                disabled={!next}
                onClick={() => next && go(next.id)}
              >
                <ChevronRight size={18} aria-hidden />
                <span className="visually-hidden">{t('order.next')}</span>
              </button>
            </span>
          </div>
        </>
      )}
    </Drawer>
  )
}
