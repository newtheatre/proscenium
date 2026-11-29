// Venue-day sheets (VD-1 to VD-5): one for each festival day and each space with a column or a
// performance that day, with the running order, other modules' sections and the hand-over notes.
import { all, can, first, newId, nowMs, refuse, theatreTimeZone, usePoint, wordsFrom, type Actor, type UnitView } from '#kit'
import catalogue from '../i18n/en-GB.json'
import { withDetails } from './details'
import { daysOf } from './festivals'
import type { SheetSection } from './points/sheet-section'
import { LIMITS } from '../shared/festival'
import type { Sheet, SheetListing, SheetNote, SheetSectionView } from '../shared/sheet'
import type { TimetableEntry } from '../shared/timetable'

const say = wordsFrom(catalogue)
const SECTION_BUDGET = 2000 // not-policy: VD-3's two seconds for one section
const NOT_FOUND = () => refuse('core.not-found', 'There is no such sheet.', { status: 404 })

/** VD-1: every festival day inside the season, by each space with a column or a performance on it. */
export async function listSheets(festivalId: string, seasonId: string): Promise<SheetListing[]> {
  const days = (await daysOf(festivalId)).map(d => d.operatingDay)
  return all<SheetListing>(`WITH d AS (SELECT value AS day FROM json_each(?3)),
      p AS (SELECT p.space_id, p.operating_day, count(*) AS n FROM core_performances p JOIN core_productions pr ON pr.id = p.production_id
        WHERE pr.season_id = ?2 AND p.state IN ('scheduled', 'completed', 'cancelled') AND p.operating_day IN (SELECT day FROM d) GROUP BY p.space_id, p.operating_day),
      pairs AS (SELECT c.space_id, d.day FROM festival_columns c, d WHERE c.festival_id = ?1 UNION SELECT space_id, operating_day FROM p)
    SELECT x.space_id AS spaceId, s.name AS space, v.name AS venue, x.day AS operatingDay, coalesce(p.n, 0) AS performances
    FROM pairs x JOIN core_spaces s ON s.id = x.space_id JOIN core_venues v ON v.id = s.venue_id
      LEFT JOIN p ON p.space_id = x.space_id AND p.operating_day = x.day
    ORDER BY x.day, lower(v.name), lower(s.name)`, festivalId, seasonId, JSON.stringify(days))
}

async function runningOrder(seasonId: string, spaceId: string, day: string) {
  const rows = await all<Omit<TimetableEntry, 'dropIn' | 'cancelled'> & { dropIn: number, cancelled: number }>(`SELECT p.id, pr.slug AS productionSlug, pr.title, NULL AS category, p.starts_at AS startsAt, p.ends_at AS endsAt,
      p.doors_at AS doorsAt, p.shape = 'drop-in' AS dropIn, p.state = 'cancelled' AS cancelled, p.space_id AS "column", s.name AS space, p.venue_id AS venueId, p.operating_day AS day
    FROM core_performances p JOIN core_productions pr ON pr.id = p.production_id JOIN core_spaces s ON s.id = p.space_id
    WHERE pr.season_id = ?1 AND p.space_id = ?2 AND p.operating_day = ?3 AND p.state IN ('scheduled', 'completed', 'cancelled')
    ORDER BY p.shape = 'drop-in' DESC, p.starts_at, p.id`, seasonId, spaceId, day)
  const detailed = await withDetails(rows.map(r => ({ ...r, dropIn: !!r.dropIn, cancelled: !!r.cancelled })))
  return detailed.map(e => ({ id: e.id, title: e.title, startsAt: e.startsAt, endsAt: e.endsAt, dropIn: e.dropIn, cancelled: e.cancelled, lineUp: e.lineUp ?? [], access: (e.access ?? []).map(a => a.label), getIn: e.getIn ?? null }))
}

/** VD-3: a section within its budget, or null for "Not available just now". */
export async function readSection(section: SheetSection, spaceId: string, day: string) {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const late = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), SECTION_BUDGET)
    })
    return await Promise.race([section.rows(spaceId, day), late])
  }
  catch {
    return null
  }
  finally {
    clearTimeout(timer)
  }
}

async function sectionsFor(actor: Actor, spaceId: string, day: string): Promise<SheetSectionView[]> {
  const out: SheetSectionView[] = []
  for (const c of await usePoint<SheetSection>('festival.sheet-section')) {
    if (!(await can(actor, c.value.ability as never)).allowed) continue
    out.push({ id: c.id, label: c.value.label, columns: [...c.value.columns], rows: await readSection(c.value, spaceId, day) })
  }
  return out
}

async function notesOf(festivalId: string, spaceId: string, day: string): Promise<SheetNote[]> {
  return all<SheetNote>(`SELECT n.id, n.body, coalesce(a.preferred_name, a.name) AS author, n.created_at AS createdAt FROM festival_day_notes n LEFT JOIN core_accounts a ON a.id = n.author_id
    WHERE n.festival_id = ? AND n.space_id = ? AND n.operating_day = ? ORDER BY n.created_at DESC, n.id DESC`, festivalId, spaceId, day)
}

interface Place { space: string, venue: string }

async function placeOn(festivalId: string, seasonId: string, spaceId: string, day: string): Promise<Place> {
  if (!(await daysOf(festivalId)).some(d => d.operatingDay === day)) NOT_FOUND()
  const place = await first<Place>(`SELECT s.name AS space, v.name AS venue FROM core_spaces s JOIN core_venues v ON v.id = s.venue_id WHERE s.id = ?3
      AND (EXISTS (SELECT 1 FROM festival_columns c WHERE c.festival_id = ?1 AND c.space_id = s.id)
        OR EXISTS (SELECT 1 FROM core_performances p JOIN core_productions pr ON pr.id = p.production_id WHERE pr.season_id = ?2 AND p.space_id = s.id AND p.operating_day = ?4))`,
  festivalId, seasonId, spaceId, day)
  return place ?? NOT_FOUND()
}

export async function sheetOf(actor: Actor, f: { id: string, seasonId: string, name: string }, spaceId: string, day: string): Promise<Sheet> {
  const place = await placeOn(f.id, f.seasonId, spaceId, day)
  const [running, sections, notes, timeZone, canNote] = await Promise.all([
    runningOrder(f.seasonId, spaceId, day),
    sectionsFor(actor, spaceId, day),
    notesOf(f.id, spaceId, day),
    theatreTimeZone(),
    can(actor, 'festival.sheet.note').then(d => d.allowed),
  ])
  return { festivalId: f.id, festival: f.name, spaceId, ...place, operatingDay: day, timeZone, running, sections, notes, canNote }
}

/** VD-5: a note added, never edited. */
export async function addNote(unit: UnitView, actor: Actor, at: { festival: { id: string, seasonId: string }, spaceId: string, day: string }, body: string): Promise<{ noteId: string }> {
  const { festival: f, spaceId, day } = at
  await placeOn(f.id, f.seasonId, spaceId, day)
  const text = body.trim()
  if (!text || text.length > LIMITS.noteBody) refuse('festival.note.length', say('festival.sheet.notes.too-long', { max: LIMITS.noteBody }), { status: 422 })
  const id = newId('fdn')
  unit.add({ sql: 'INSERT INTO festival_day_notes (id, festival_id, space_id, operating_day, body, author_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', params: [id, f.id, spaceId, day, text, actor.accountId ?? null, nowMs()] })
  unit.audit({ action: 'create', record: ['festival.festival', f.id], detail: { noteId: id, spaceId, operatingDay: day } })
  return { noteId: id }
}

/** The notes of festivals whose last day is longer ago than the retention setting. */
export function pruneNotes(unit: UnitView, today: string, keepForDays: number): void {
  unit.add({
    sql: 'DELETE FROM festival_day_notes WHERE festival_id IN (SELECT d.festival_id FROM festival_days d GROUP BY d.festival_id HAVING julianday(?) - julianday(max(d.operating_day)) > ?)',
    params: [today, keepForDays],
  })
  unit.audit({ action: 'delete', detail: { pruned: 'day-notes', keepForDays } })
}
