import { parsePeriod } from '../../api/query'
import { useSummary } from '../../api/queries'
import { PERIODS } from '../../api/types'
import { ErrorState, Loading } from '../../components/States'
import { KpiCard } from '../../components/KpiCard'
import { useI18n } from '../../i18n/context'
import { useUrlParams } from '../../lib/useUrlParams'
import { RegionChart, RevenueChart } from './charts'

export default function OverviewPage() {
  const { t, fmt } = useI18n()
  const { params, update } = useUrlParams()
  const period = parsePeriod(params)
  const { data, isPending, isError, refetch } = useSummary(period)

  return (
    <>
      <title>{`${t('nav.overview')} · ${t('app.name')}`}</title>
      <div className="page-header">
        <div>
          <h1>{t('nav.overview')}</h1>
          {data && <p className="muted">{t('app.dataNote', { date: fmt.date(data.to) })}</p>}
        </div>
        <div className="segmented" role="group" aria-label={t('period.label')}>
          {PERIODS.map((p) => (
            <button key={p} type="button" aria-pressed={p === period} onClick={() => update({ period: p })}>
              {t(`period.${p}`)}
            </button>
          ))}
        </div>
      </div>

      {isPending ? (
        <Loading rows={4} />
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : (
        <>
          <h2 className="visually-hidden" id="kpi-title">
            {t('kpi.title')}
          </h2>
          <section className="kpi-grid" aria-labelledby="kpi-title">
            <KpiCard label={t('kpi.revenue')} kpi={data.kpis.revenue} format={fmt.currency} />
            <KpiCard label={t('kpi.orders')} kpi={data.kpis.orders} format={fmt.number} />
            <KpiCard label={t('kpi.avgOrderValue')} kpi={data.kpis.avgOrderValue} format={fmt.currency} />
            <KpiCard
              label={t('kpi.cancellationRate')}
              kpi={data.kpis.cancellationRate}
              format={fmt.percent}
              higherIsBetter={false}
            />
          </section>

          <section className="card" aria-labelledby="revenue-title">
            <h2 id="revenue-title">{t('chart.revenue')}</h2>
            <RevenueChart data={data.revenueSeries} granularity={data.granularity} />
          </section>

          <div className="grid-2">
            <section className="card" aria-labelledby="regions-title">
              <h2 id="regions-title">{t('chart.regions')}</h2>
              <RegionChart data={data.revenueByRegion} />
            </section>
            <section className="card" aria-labelledby="products-title">
              <h2 id="products-title">{t('chart.topProducts')}</h2>
              <ol className="rank-list">
                {data.topProducts.map((p) => (
                  <li key={p.productId}>
                    <div className="rank-main">
                      <span className="rank-name">{p.name}</span>
                      <span className="muted">
                        {t(`category.${p.category}`)} · {fmt.number(p.units)} {t('col.units').toLowerCase()}
                      </span>
                    </div>
                    <span className="rank-value">{fmt.currency(p.revenue)}</span>
                    <span
                      className="rank-bar"
                      aria-hidden="true"
                      style={{ inlineSize: `${(p.revenue / data.topProducts[0].revenue) * 100}%` }}
                    />
                  </li>
                ))}
              </ol>
            </section>
          </div>
        </>
      )}
    </>
  )
}
