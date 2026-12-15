// The festival site (TT-10 to TT-13): while festival.site.shape is `festival`, the current festival
// owns the front page, the menu's first entries and the address production pages live at.
import { all, first, today, useSetting, type Actor } from '#kit'
import type { CurrentFestival, SiteFestival, VenueEvents } from '../shared/site'
import { allOf, festivalBySlug } from './timetable'

interface Edition extends SiteFestival { state: string }

const VISITOR: Actor = { kind: 'anonymous' }

/** Every public festival with days inside its season, by its first and last day. */
async function editions(): Promise<Edition[]> {
  return all<Edition>(`SELECT s.slug, s.name, f.state, min(d.operating_day) AS firstDay, max(d.operating_day) AS lastDay
    FROM festival_festivals f JOIN core_seasons s ON s.id = f.season_id
      JOIN festival_days d ON d.festival_id = f.id AND d.operating_day BETWEEN s.starts_on AND s.ends_on
    WHERE f.state IN ('announced', 'archived') GROUP BY f.id`)
}

const plain = ({ slug, name, firstDay, lastDay }: Edition): SiteFestival => ({ slug, name, firstDay, lastDay })

/** TT-10: the announced festival running today, else the next to start, else the one that ended last. */
export async function currentFestival(): Promise<SiteFestival | null> {
  const [known, on] = await Promise.all([editions(), today()])
  const announced = known.filter(e => e.state === 'announced')
  const running = announced.find(e => e.firstDay <= on && e.lastDay >= on)
  const next = announced.filter(e => e.firstDay > on).sort((a, b) => a.firstDay.localeCompare(b.firstDay))[0]
  const last = known.filter(e => e.lastDay < on).sort((a, b) => b.lastDay.localeCompare(a.lastDay))[0]
  const found = running ?? next ?? last
  return found ? plain(found) : null
}

/** FE-38: festivals that are over or archived, newest first, for "Past festivals". */
export async function pastFestivals(): Promise<{ festivals: SiteFestival[] }> {
  const [known, on] = await Promise.all([editions(), today()])
  return { festivals: known.filter(e => e.state === 'archived' || e.lastDay < on).sort((a, b) => b.lastDay.localeCompare(a.lastDay)).map(plain) }
}

export async function isFestivalSite(): Promise<boolean> {
  return await useSetting('festival.site.shape') === 'festival'
}

/** TT-10 to TT-13 apply only while the site is a festival site and a festival exists to show. */
export async function festivalSiteApplies(): Promise<boolean> {
  return await isFestivalSite() && !!await currentFestival()
}

export async function siteCurrent(): Promise<CurrentFestival> {
  const [shape, festival] = await Promise.all([useSetting('festival.site.shape'), currentFestival()])
  return { shape: shape === 'festival' ? 'festival' : 'theatre', festival }
}

/** P12's cheap test: does the current festival have an event at this venue? */
export async function venueInFestival(venueId: string): Promise<boolean> {
  const current = await festivalSiteApplies() ? await currentFestival() : null
  if (!current) return false
  return !!await first(`SELECT 1 AS one FROM core_performances p JOIN core_productions pr ON pr.id = p.production_id JOIN core_seasons s ON s.id = pr.season_id
    WHERE s.slug = ? AND p.venue_id = ? AND pr.state = 'published' AND pr.listed = 1 AND p.operating_day BETWEEN ? AND ? LIMIT 1`, current.slug, venueId, current.firstDay, current.lastDay)
}

/** FE-37: which of these venues have an event in the current festival, each marked with its name. */
export async function venuesInFestival(venueIds: string[]): Promise<Record<string, { key: string, params: Record<string, string> }>> {
  const current = await festivalSiteApplies() ? await currentFestival() : null
  if (!current) return {}
  const found = await all<{ venueId: string }>(`SELECT DISTINCT p.venue_id AS venueId FROM core_performances p JOIN core_productions pr ON pr.id = p.production_id JOIN core_seasons s ON s.id = pr.season_id
    WHERE s.slug = ? AND p.venue_id IN (SELECT value FROM json_each(?)) AND pr.state = 'published' AND pr.listed = 1 AND p.operating_day BETWEEN ? AND ?`, current.slug, JSON.stringify(venueIds), current.firstDay, current.lastDay)
  return Object.fromEntries(found.map(f => [f.venueId, { key: 'festival.site.venue-mark', params: { festival: current.name } }]))
}

/** P12 (TT-11): the venue's events in the current festival, by day. */
export async function venueEvents(venueId: string): Promise<VenueEvents> {
  const current = await festivalSiteApplies() ? await currentFestival() : null
  if (!current) return { festival: null, days: [] }
  const { entries } = await allOf(await festivalBySlug(current.slug, VISITOR))
  const days = new Map<string, typeof entries>()
  for (const e of entries.filter(x => x.venueId === venueId)) days.set(e.day, [...days.get(e.day) ?? [], e])
  return { festival: current, days: [...days].map(([day, list]) => ({ day, entries: list })) }
}
