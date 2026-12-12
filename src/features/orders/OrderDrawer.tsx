import { useCallback } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useOrder } from '../../api/queries'
import { Drawer } from '../../components/Drawer'
import { ErrorState, Loading } from '../../components/States'
import { StatusBadge } from '../../components/StatusBadge'
import { useI18n } from '../../i18n/context'
import { ApiError } from '../../api/client'

export default function OrderDrawer() {
  const { t, fmt } = useI18n()
  const { orderId = '' } = useParams()
  const { search } = useLocation()
  const navigate = useNavigate()
  const close = useCallback(() => void navigate({ pathname: '/orders', search }), [navigate, search])
  const { data: order, isPending, error, refetch } = useOrder(orderId)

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
          <dl className="details">
            <dt>{t('col.status')}</dt>
            <dd>
              <StatusBadge status={order.status} />
            </dd>
            <dt>{t('col.date')}</dt>
            <dd>{fmt.date(order.date)}</dd>
            <dt>{t('col.customer')}</dt>
            <dd>
              <Link to={`/customers/${order.customerId}`}>{order.customerName}</Link>
            </dd>
            <dt>{t('col.region')}</dt>
            <dd>{t(`region.${order.region}`)}</dd>
            <dt>{t('col.channel')}</dt>
            <dd>{t(`channel.${order.channel}`)}</dd>
          </dl>
          <h3>{t('order.items')}</h3>
          <table className="compact">
            <thead>
              <tr>
                <th scope="col">{t('col.product')}</th>
                <th scope="col" className="num">
                  {t('col.quantity')}
                </th>
                <th scope="col" className="num">
                  {t('col.unitPrice')}
                </th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item) => (
                <tr key={item.productId}>
                  <td>{item.productName}</td>
                  <td className="num">{fmt.number(item.quantity)}</td>
                  <td className="num">{fmt.currency(item.unitPrice)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" colSpan={2}>
                  {t('col.total')}
                </th>
                <td className="num strong">{fmt.currency(order.total)}</td>
              </tr>
            </tfoot>
          </table>
        </>
      )}
    </Drawer>
  )
}
