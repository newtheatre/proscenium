// What a list shows of many performances or productions, each read in one statement whatever the
// number of ids, for screens that would otherwise read them one row at a time.
import { all } from '#kit'
import { placeOf } from '../places/service'
import type { PerformanceState } from './performances'

export interface PerformanceSummary {
  id: string
  productionId: string
  productionTitle: string
  productionSlug: string
  startsAt: number
  endsAt: number
  state: PerformanceState
  spaceId: string
  /** The space and its venue as one name, as placeName gives it. */
  place: string
}

/** Performances by id, with their production's title and their place; an unknown id is left out. */
export async function performanceSummaries(ids: readonly string[]): Promise<Map<string, PerformanceSummary>> {
  if (!ids.length) return new Map()
  const rows = await all<{ id: string, production_id: string, title: string, slug: string, starts_at: number, ends_at: number, state: PerformanceState, space_id: string, space: string, venue: string }>(
    `SELECT f.id, f.production_id, p.title, p.slug, f.starts_at, f.ends_at, f.state, f.space_id, s.name AS space, v.name AS venue
      FROM core_performances f JOIN core_productions p ON p.id = f.production_id JOIN core_spaces s ON s.id = f.space_id JOIN core_venues v ON v.id = s.venue_id
      WHERE f.id IN (SELECT value FROM json_each(?))`, JSON.stringify([...new Set(ids)]))
  return new Map(rows.map(r => [r.id, {
    id: r.id, productionId: r.production_id, productionTitle: r.title, productionSlug: r.slug, startsAt: r.starts_at, endsAt: r.ends_at,
    state: r.state, spaceId: r.space_id, place: placeOf(r.space, r.venue),
  }]))
}

/** Productions' titles and addresses by id; an unknown id is left out. */
export async function productionNames(ids: readonly string[]): Promise<Map<string, { title: string, slug: string }>> {
  if (!ids.length) return new Map()
  const rows = await all<{ id: string, title: string, slug: string }>('SELECT id, title, slug FROM core_productions WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify([...new Set(ids)]))
  return new Map(rows.map(r => [r.id, { title: r.title, slug: r.slug }]))
}
