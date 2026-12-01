// Festival control (L1, FE-22, AT-1 to AT-4): every shown column at once, with what is on, inside
// against capacity from other modules' door counts, and what starts next. Nothing here writes.
import { all, first, localDate, log, nowMs, usePoint, useSetting } from '#kit'
import { capacityOf, dayRule, operatingDayAt } from '#modules/core'
import { festivalById, seasonById } from './festivals'
import { columnsShown } from './timetable'
import type { Headcount } from './points/headcount'
import { isOnAt, nowAndNextOf, tileState } from '../shared/control'
import type { ControlTile, ControlView, TileItem } from '../shared/control'
import { OTHER } from '../shared/timetable'

const CHUNK = 90 // not-policy: bound parameters per statement (0006)
const SECOND = 1000 // not-policy: milliseconds in a second

interface Chosen { id: string, seasonId: string, name: string, slug: string }

/** The first festival day from today that is inside the season, or null once it is over. */
export async function dayFrom(f: { id: string, seasonId: string }, today: string): Promise<string | null> {
  const row = await first<{ day: string | null }>(`SELECT min(d.operating_day) AS day FROM festival_days d JOIN core_seasons s ON s.id = ?2
    WHERE d.festival_id = ?1 AND d.operating_day >= ?3 AND d.operating_day BETWEEN s.starts_on AND s.ends_on`, f.id, f.seasonId, today)
  return row?.day ?? null
}

/** An announced festival running today, else the next to start: what control opens on. */
export async function current(today: string): Promise<Chosen | null> {
  return first<Chosen>(`SELECT f.id, f.season_id AS seasonId, s.name, s.slug FROM festival_festivals f JOIN core_seasons s ON s.id = f.season_id
      JOIN festival_days d ON d.festival_id = f.id
    WHERE f.state = 'announced' AND d.operating_day >= ? AND d.operating_day BETWEEN s.starts_on AND s.ends_on
    GROUP BY f.id ORDER BY min(d.operating_day), f.id LIMIT 1`, today)
}

async function chosen(id: string, today: string): Promise<Chosen | null> {
  if (id === 'current') return current(today)
  const row = await festivalById(id)
  const season = await seasonById(row.seasonId)
  return { id: row.id, seasonId: row.seasonId, name: season.name, slug: season.slug }
}

/** The day's scheduled performances in the festival's shown columns, by space. */
async function itemsOn(f: Chosen, day: string): Promise<Map<string, TileItem[]>> {
  const rows = await all<Omit<TileItem, 'dropIn'> & { spaceId: string, dropIn: number }>(`SELECT p.id, p.space_id AS spaceId, pr.title, p.starts_at AS startsAt, p.ends_at AS endsAt, p.doors_at AS doorsAt, p.shape = 'drop-in' AS dropIn
    FROM core_performances p JOIN core_productions pr ON pr.id = p.production_id
    WHERE pr.season_id = ?1 AND p.operating_day = ?2 AND p.state = 'scheduled'
      AND p.space_id IN (SELECT space_id FROM festival_columns WHERE festival_id = ?3 AND shown = 1)
    ORDER BY p.starts_at, p.id`, f.seasonId, day, f.id)
  const by = new Map<string, TileItem[]>()
  for (const { spaceId, dropIn, ...item } of rows) by.set(spaceId, [...by.get(spaceId) ?? [], { ...item, dropIn: !!dropIn }])
  return by
}

/** AT-1: inside, summed over every contributor, for each performance; a failing contributor adds nothing and is logged. */
async function insideOf(sources: readonly { id: string, value: Headcount }[], ids: readonly string[]): Promise<Map<string, number>> {
  const inside = new Map<string, number>()
  for (let i = 0; i < ids.length; i += CHUNK) {
    const chunk = ids.slice(i, i + CHUNK)
    for (const source of sources) {
      const counts = await source.value.counts(chunk).catch((error: unknown) => {
        log.warn('festival.headcount-failed', { contributor: source.id, error: error instanceof Error ? error.message : String(error) })
        return {} as Awaited<ReturnType<Headcount['counts']>>
      })
      for (const [id, figures] of Object.entries(counts)) inside.set(id, (inside.get(id) ?? 0) + figures.inside)
    }
  }
  return inside
}

async function capacityAcross(items: readonly TileItem[]): Promise<number | null> {
  const each = await Promise.all(items.map(i => capacityOf(i.id)))
  return each.some(c => c === null) ? null : each.reduce<number>((sum, c) => sum + c!, 0)
}

interface Reading { at: number, warnAt: number, counting: boolean, inside: Map<string, number> }

async function tileOf(column: { id: string, label: string, colour: string | null }, items: readonly TileItem[], r: Reading): Promise<ControlTile> {
  const { now, next } = nowAndNextOf(items, r.at)
  const inside = r.counting && now.length ? now.reduce((sum, i) => sum + (r.inside.get(i.id) ?? 0), 0) : null
  const capacity = now.length ? await capacityAcross(now) : null
  return { spaceId: column.id, label: column.label, colour: column.colour, now, next, inside, capacity, state: tileState(inside, capacity, r.warnAt) }
}

/** The theatre's operating day now, which runs past midnight to the day's start. */
export async function operatingToday(at: number): Promise<string> {
  const rule = await dayRule()
  return rule ? operatingDayAt(at, rule) : localDate(at)
}

/** L1: the control screen for a festival, or for the current one when asked for 'current'. */
export async function controlOf(id: string): Promise<ControlView> {
  const at = nowMs()
  const [today, warnAt, refresh] = await Promise.all([operatingToday(at), useSetting('festival.control.warn-at'), useSetting('festival.control.refresh')])
  const base = { readAt: at, refreshMs: Number(refresh) * SECOND, warnAt: Number(warnAt) }
  const f = await chosen(id, today)
  const day = f ? await dayFrom(f, today) : null
  const sources = await usePoint<Headcount>('festival.headcount')
  if (!f || !day) return { ...base, festival: f && { id: f.id, name: f.name, slug: f.slug }, day: null, running: false, counting: sources.length > 0, tiles: [] }
  const [columns, items] = await Promise.all([columnsShown(f.id), itemsOn(f, day)])
  const onNow = [...items.values()].flat().filter(i => isOnAt(i, at)).map(i => i.id)
  const reading: Reading = { at, warnAt: base.warnAt, counting: sources.length > 0, inside: await insideOf(sources, onNow) }
  const tiles = await Promise.all(columns.filter(c => c.id !== OTHER).map(c => tileOf(c, items.get(c.id) ?? [], reading)))
  return { ...base, festival: { id: f.id, name: f.name, slug: f.slug }, day, running: day === today, counting: reading.counting, tiles }
}
