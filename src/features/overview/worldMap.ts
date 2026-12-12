import { geoCentroid, geoEqualEarth, geoPath } from 'd3-geo'
import { feature, merge, mesh } from 'topojson-client'
import type { GeometryCollection, MultiPolygon, Polygon, Topology } from 'topojson-specification'
import atlas from 'world-atlas/countries-110m.json'
import { REGIONS, type Region } from '../../api/types'

// Natural Earth country shapes (public domain) via world-atlas, grouped into the dataset's five sales regions.
const topology = atlas as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>
const countries = topology.objects.countries
const NORTH_AMERICA = new Set(['United States of America', 'Canada', 'Greenland'])

function regionOf(name: string, [lon, lat]: [number, number]): Region | null {
  if (name === 'Antarctica') return null
  if (NORTH_AMERICA.has(name)) return 'na'
  if (lon < -25) return 'latam'
  if (name === 'Russia' || (lat > 36 && (lon < 45 || (lat > 50 && lon < 60)))) return 'eu'
  if (lon < 63 && lat <= 36) return 'mea'
  return 'apac'
}

const regionById = new Map(
  feature(topology, countries).features.map((f) => [
    f.id,
    regionOf(f.properties.name, geoCentroid(f) as [number, number]),
  ]),
)
const inRegion = (region: Region) =>
  countries.geometries.filter((g) => regionById.get(g.id) === region) as (Polygon | MultiPolygon)[]
const mapped = {
  type: 'GeometryCollection' as const,
  geometries: countries.geometries.filter((g) => regionById.get(g.id)),
}

export const MAP_WIDTH = 960
const projection = geoEqualEarth().fitWidth(MAP_WIDTH, feature(topology, mapped))
const path = geoPath(projection)
export const MAP_HEIGHT = Math.ceil(path.bounds(feature(topology, mapped))[1][1])

export const REGION_SHAPES = REGIONS.map((region) => ({
  region,
  d: path(merge(topology, inRegion(region))) ?? '',
}))

/** Country borders inside each region: drawn thin so the regions read as one shape. */
export const COUNTRY_BORDERS =
  path(mesh(topology, countries, (a, b) => a !== b && regionById.get(a.id) === regionById.get(b.id))) ?? ''
