// Festivals (spec part 3): reading one, the list of seasons that are or may become festivals,
// making a season a festival (FS-1) and saving its opening, words and visitor information.
import { all, can, first, newId, nowMs, refuse, requireAbility, today, useSetting } from '#kit'
import type { Actor, UnitView } from '#kit'
import { contrast } from '#modules/core'
import { mapOf } from './map'
import { timing } from '../shared/festival'
import type { FestivalColumn, FestivalDay, FestivalDetails, FestivalListItem, FestivalSeason, FestivalState, FestivalView, Opens } from '../shared/festival'

export interface FestivalRow extends FestivalDetails { id: string, seasonId: string, state: FestivalState, announcedAt: number | null }
type Ability = 'festival.festival.manage' | 'festival.timetable.preview'

const SEASON = 'id, slug, name, starts_on AS startsOn, ends_on AS endsOn, state'
const FESTIVAL = `id, season_id AS seasonId, state, opens, opens_at AS opensAt, announced_at AS announcedAt, word_event AS wordEvent,
  word_events AS wordEvents, word_festival AS wordFestival, info, travel_minutes AS travelMinutes`

export async function seasonById(id: string): Promise<FestivalSeason> {
  const season = await first<FestivalSeason>(`SELECT ${SEASON} FROM core_seasons WHERE id = ?`, id)
  if (!season) refuse('core.not-found', 'There is no such season.', { status: 404 })
  return season!
}

export async function festivalById(id: string | undefined): Promise<FestivalRow> {
  const row = id ? await first<FestivalRow>(`SELECT ${FESTIVAL} FROM festival_festivals WHERE id = ?`, id) : null
  if (!row) refuse('core.not-found', 'There is no such festival.', { status: 404 })
  return row!
}

export async function festivalOfSeason(seasonId: string): Promise<FestivalRow | null> {
  return first<FestivalRow>(`SELECT ${FESTIVAL} FROM festival_festivals WHERE season_id = ?`, seasonId)
}

/** The festival, once the actor is found to hold the ability on its season. */
export async function festivalFor(actor: Actor, id: string | undefined, ability: Ability): Promise<FestivalRow> {
  const row = await festivalById(id)
  await requireAbility(actor, ability, ['core.season', row.seasonId])
  return row
}

const allowed = async (actor: Actor, ability: Ability, seasonId: string) => (await can(actor, ability, ['core.season', seasonId])).allowed

/** C1: every season not archived, and each archived one that was a festival, for whoever may see it. */
export async function listFestivals(actor: Actor): Promise<FestivalListItem[]> {
  const on = await today()
  const rows = await all<FestivalSeason & { festivalId: string | null, festivalState: FestivalState | null, days: number, firstDay: string | null, lastDay: string | null, running: number }>(
    `SELECT s.id, s.slug, s.name, s.starts_on AS startsOn, s.ends_on AS endsOn, s.state, f.id AS festivalId, f.state AS festivalState,
       (SELECT count(*) FROM festival_days d WHERE d.festival_id = f.id) AS days,
       (SELECT min(operating_day) FROM festival_days d WHERE d.festival_id = f.id) AS firstDay,
       (SELECT max(operating_day) FROM festival_days d WHERE d.festival_id = f.id) AS lastDay,
       EXISTS (SELECT 1 FROM festival_days d WHERE d.festival_id = f.id AND d.operating_day = ?) AS running
     FROM core_seasons s LEFT JOIN festival_festivals f ON f.season_id = s.id
     WHERE s.state <> 'archived' OR f.id IS NOT NULL
     ORDER BY s.starts_on DESC, s.name`, on)
  const items: FestivalListItem[] = []
  const sheets = (await can(actor, 'festival.sheet.view')).allowed
  for (const r of rows) {
    const manage = await allowed(actor, 'festival.festival.manage', r.id)
    const sees = manage || (!!r.festivalId && await allowed(actor, 'festival.timetable.preview', r.id))
    if (!sees && !(r.festivalId && sheets)) continue
    const season: FestivalSeason = { id: r.id, slug: r.slug, name: r.name, startsOn: r.startsOn, endsOn: r.endsOn, state: r.state }
    const festival = r.festivalId ? { id: r.festivalId, state: r.festivalState!, days: r.days, firstDay: r.firstDay, lastDay: r.lastDay, running: !!r.running, over: !!r.lastDay && r.lastDay < on } : null
    items.push({ season, festival, mayCreate: manage && !festival && r.state !== 'archived', sheetsOnly: !sees })
  }
  // The festival on today first, so the one being run is at the top.
  return items.sort((a, b) => Number(!!b.festival?.running) - Number(!!a.festival?.running))
}

/** FS-1: a season not archived, with no festival yet. The unique index settles two at once. */
export async function createFestival(unit: UnitView, actor: Actor, seasonId: string): Promise<{ festivalId: string }> {
  const season = await seasonById(seasonId)
  await requireAbility(actor, 'festival.festival.manage', ['core.season', season.id])
  if (season.state === 'archived') refuse('festival.season-archived', 'An archived season cannot become a festival.', { status: 409, remedy: 'Publish the season again first.' })
  if (await festivalOfSeason(season.id)) refuse('festival.already', 'This season is already a festival.', { status: 409, remedy: 'Open its festival instead.' })
  const id = newId('fvl')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO festival_festivals (id, season_id, state, opens, created_by, created_at, updated_at)
          SELECT ?, ?, 'draft', 'with-plan', ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM festival_festivals WHERE season_id = ?)`,
    params: [id, season.id, actor.accountId ?? null, at, at, season.id],
  }).expect(1, { code: 'festival.already', reason: 'Someone made this season a festival just now.', remedy: 'Reload the page to open it.' })
  unit.audit({ action: 'create', record: ['festival.festival', id], detail: { seasonId: season.id } })
  return { festivalId: id }
}

/** Switching "This season is a festival" off: only a draft never announced, so no public page ever showed it. */
export function removeFestival(unit: UnitView, row: FestivalRow): void {
  if (row.state !== 'draft' || row.announcedAt !== null) refuse('festival.was-announced', 'A festival that has been announced stays, as its record.', { status: 409, remedy: 'Withdraw or archive it instead.' })
  unit.add({ sql: 'DELETE FROM festival_days WHERE festival_id = ?', params: [row.id] })
  unit.add({ sql: 'DELETE FROM festival_columns WHERE festival_id = ?', params: [row.id] })
  unit.add({ sql: 'DELETE FROM festival_day_notes WHERE festival_id = ?', params: [row.id] })
  unit.add({ sql: 'DELETE FROM festival_festivals WHERE id = ? AND state = \'draft\' AND announced_at IS NULL', params: [row.id] })
    .expect(1, { code: 'festival.changed', reason: 'Someone else changed this festival just now.', remedy: 'Reload the page and try again.' })
  unit.audit({ action: 'delete', record: ['festival.festival', row.id], detail: { seasonId: row.seasonId } })
}

export type DetailsPatch = Partial<FestivalDetails>

const DETAIL_COLUMNS: Record<keyof FestivalDetails, string> = {
  opens: 'opens', opensAt: 'opens_at', wordEvent: 'word_event', wordEvents: 'word_events', wordFestival: 'word_festival', info: 'info', travelMinutes: 'travel_minutes',
}

/** The Opening, Wording and Visitors sections of C2. A time to open is needed only to open at a time. */
export function saveDetails(unit: UnitView, row: FestivalRow, patch: DetailsPatch): void {
  const opens: Opens = patch.opens ?? row.opens
  const opensAt = patch.opensAt !== undefined ? patch.opensAt : row.opensAt
  if (opens === 'at-time' && opensAt === null) refuse('festival.opens-at-needed', 'Choose when the timetable opens.', { status: 422, fields: { opensAt: 'Choose a date and time.' } })
  const keys = (Object.keys(patch) as (keyof FestivalDetails)[]).filter(k => patch[k] !== undefined)
  if (!keys.length) return
  const sets = keys.map(k => `${DETAIL_COLUMNS[k]} = ?`).join(', ')
  unit.add({ sql: `UPDATE festival_festivals SET ${sets}, updated_at = ? WHERE id = ?`, params: [...keys.map(k => patch[k] ?? null), nowMs(), row.id] })
  unit.audit({ action: 'update', record: ['festival.festival', row.id], detail: { fields: keys } })
}

export async function daysOf(festivalId: string): Promise<FestivalDay[]> {
  return all<FestivalDay>(`SELECT operating_day AS operatingDay, label, grid_from AS gridFrom, grid_until AS gridUntil, note
    FROM festival_days WHERE festival_id = ? ORDER BY operating_day`, festivalId)
}

const PAGE = '#ffffff' // not-policy: the public page's background, which a marker stands on
const MARKER_CONTRAST = 3 // not-policy: WCAG's minimum for a mark that is not text
const UNSAVED = 1_000_000 // not-policy: unsaved columns sort after every saved one

/** Saved columns first in their order, then spaces with performances in the season that have none. */
export async function columnsOf(festivalId: string, seasonId: string): Promise<FestivalColumn[]> {
  const rows = await all<Omit<FestivalColumn, 'shown' | 'saved' | 'faint'> & { shown: number | null }>(
    `WITH used AS (SELECT p.space_id, count(*) AS n FROM core_performances p JOIN core_productions pr ON pr.id = p.production_id
                   WHERE pr.season_id = ?1 AND p.state <> 'draft' GROUP BY p.space_id)
     SELECT s.id AS spaceId, s.name AS spaceName, v.name AS venueName, c.short_label AS shortLabel, c.colour, coalesce(c.sort, ${UNSAVED}) AS sort,
       c.shown, coalesce(u.n, 0) AS performances
     FROM core_spaces s JOIN core_venues v ON v.id = s.venue_id
       LEFT JOIN festival_columns c ON c.space_id = s.id AND c.festival_id = ?2
       LEFT JOIN used u ON u.space_id = s.id
     WHERE c.space_id IS NOT NULL OR u.space_id IS NOT NULL
     ORDER BY sort, v.name, s.name`, seasonId, festivalId)
  return rows.map(r => ({ ...r, saved: r.shown !== null, shown: r.shown === null ? true : !!r.shown, faint: !!r.colour && contrast(r.colour, PAGE) < MARKER_CONTRAST }))
}

/** The settings' words, which a festival's blank words take. */
export async function wordDefaults(): Promise<FestivalView['defaults']> {
  const [event, events, festival] = await Promise.all([useSetting('festival.wording.event'), useSetting('festival.wording.events'), useSetting('festival.wording.festival')])
  return { event: String(event), events: String(events), festival: String(festival) }
}

export async function viewFestival(actor: Actor, row: FestivalRow): Promise<FestivalView> {
  const [season, days, columns, on, defaults, manage, sheets, attendance, map, control] = await Promise.all([
    seasonById(row.seasonId), daysOf(row.id), columnsOf(row.id, row.seasonId), today(), wordDefaults(), allowed(actor, 'festival.festival.manage', row.seasonId),
    can(actor, 'festival.sheet.view').then(d => d.allowed), can(actor, 'festival.attendance.view').then(d => d.allowed), mapOf(row.id),
    can(actor, 'festival.control.view').then(d => d.allowed),
  ])
  return { ...row, map, season, days, columns, ...timing(days, on), defaults, may: { manage, sheets, attendance, control } }
}
