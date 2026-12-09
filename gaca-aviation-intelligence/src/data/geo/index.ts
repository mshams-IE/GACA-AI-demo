import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson'
import raw from './sau-adm1.json'
import neighbours from './neighbours.json'
import { AIRPORTS } from '../aviation/master'

export interface RegionProps {
  id: string
  iso: string
  nameEn: string
  nameAr: string
}

export const REGIONS_GEO = raw as unknown as FeatureCollection<Polygon | MultiPolygon, RegionProps> & { attribution: string }
export const GEO_ATTRIBUTION = REGIONS_GEO.attribution
/** Land outside the Kingdom, for context only: it carries no outage data and no assets. */
export const NEIGHBOURS_GEO = neighbours as unknown as FeatureCollection<Polygon | MultiPolygon, { near: number }> & { attribution: string }

export type BBox = [number, number, number, number]

function ringsOf(f: Feature<Polygon | MultiPolygon>): number[][][] {
  return f.geometry.type === 'Polygon' ? [f.geometry.coordinates[0]] : f.geometry.coordinates.map((p) => p[0])
}

export function featureBBox(f: Feature<Polygon | MultiPolygon>): BBox {
  let [a, b, c, d] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const ring of ringsOf(f))
    for (const [x, y] of ring) {
      a = Math.min(a, x)
      b = Math.min(b, y)
      c = Math.max(c, x)
      d = Math.max(d, y)
    }
  return [a, b, c, d]
}

export const KSA_BBOX: BBox = REGIONS_GEO.features.reduce<BBox>(
  (acc, f) => {
    const bb = featureBBox(f)
    return [Math.min(acc[0], bb[0]), Math.min(acc[1], bb[1]), Math.max(acc[2], bb[2]), Math.max(acc[3], bb[3])]
  },
  [Infinity, Infinity, -Infinity, -Infinity],
)

export const REGION_BBOX: Record<string, BBox> = Object.fromEntries(REGIONS_GEO.features.map((f) => [f.properties.id, featureBBox(f)]))

/** Anchor for region labels: the region's busiest airport, else the bbox centre. */
export const REGION_ANCHOR: Record<string, [number, number]> = Object.fromEntries(
  REGIONS_GEO.features.map((f) => {
    const id = f.properties.id
    const main = AIRPORTS.filter((a) => a.regionId === id).sort((a, b) => b.pax2025M - a.pax2025M)[0]
    if (main) return [id, main.coordinates]
    const bb = REGION_BBOX[id]
    return [id, [(bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2]]
  }),
)
