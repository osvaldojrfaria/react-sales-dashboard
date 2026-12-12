import { useState, type MouseEvent } from 'react'
import { Link } from 'react-router'
import type { Region, Summary } from '../../api/types'
import { useI18n } from '../../i18n/context'
import { COUNTRY_BORDERS, MAP_HEIGHT, MAP_WIDTH, REGION_SHAPES } from './worldMap'

interface Hover {
  region: Region
  x: number
  y: number
}

/** Choropleth of revenue by sales region: one hue, lighter to darker; every region links to its orders. */
export default function RegionMap({ summary }: { summary: Summary }) {
  const { t, fmt } = useI18n()
  const [hover, setHover] = useState<Hover | null>(null)
  const rows = new Map(summary.revenueByRegion.map((r) => [r.region, r]))
  const values = summary.revenueByRegion.map((r) => r.revenue)
  const total = values.reduce((sum, v) => sum + v, 0) || 1
  const min = Math.min(...values)
  const max = Math.max(...values)
  const shade = (value: number) => Math.round(18 + (82 * (value - min)) / (max - min || 1))
  const link = (region: Region) =>
    `/orders?${new URLSearchParams({ region, from: summary.from, to: summary.to })}`

  const track = (region: Region) => (event: MouseEvent<SVGElement>) => {
    const box = event.currentTarget.ownerSVGElement?.parentElement?.getBoundingClientRect()
    if (box) setHover({ region, x: event.clientX - box.left, y: event.clientY - box.top })
  }
  const hovered = hover && rows.get(hover.region)

  return (
    <div className="map">
      {/* Mouse shortcut only: the region list beside the map carries the same links for keyboards and screen readers. */}
      <div className="map-plot" aria-hidden="true" onMouseLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} className="map-svg">
          {REGION_SHAPES.map(({ region, d }) => {
            const row = rows.get(region)
            const revenue = row?.revenue ?? 0
            return (
              <Link key={region} to={link(region)} className="map-region" tabIndex={-1}>
                <path
                  d={d}
                  onMouseMove={track(region)}
                  style={{ fill: `color-mix(in oklab, var(--map-hi) ${shade(revenue)}%, var(--map-lo))` }}
                />
              </Link>
            )
          })}
          <path d={COUNTRY_BORDERS} className="map-borders" />
        </svg>
        {hover && hovered && (
          <div className="tooltip map-tooltip" style={{ left: hover.x, top: hover.y }}>
            <p className="tooltip-title">{t(`region.${hover.region}`)}</p>
            <p className="tooltip-row">
              {t('kpi.revenue')}
              <strong>{fmt.currency(hovered.revenue)}</strong>
            </p>
            <p className="tooltip-row">
              {t('col.orders')}
              <strong>{fmt.number(hovered.orders)}</strong>
            </p>
            <p className="tooltip-row muted">
              {t('chart.share')}
              <strong>{fmt.percent(hovered.revenue / total)}</strong>
            </p>
          </div>
        )}
      </div>
      <div className="map-legend" aria-hidden="true">
        <span>{fmt.compactCurrency(min)}</span>
        <span className="map-ramp" />
        <span>{fmt.compactCurrency(max)}</span>
      </div>
    </div>
  )
}
