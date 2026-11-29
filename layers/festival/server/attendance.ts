// Attendance (C6, FE-23, AT-2): Box office's door figures and Festival's stars over the festival's
// days, read through core's readMeasure as Festival itself, by day, space, collection and production.
import { all, wordsFrom } from '#kit'
import type { Breakdown, MeasureQuery } from '#kit'
import { collectionsFor, readMeasure, type MeasureAnswer } from '#modules/core'
import catalogue from '../i18n/en-GB.json'
import { daysOf, seasonById, type FestivalRow } from './festivals'
import type { AttendanceBreakdown, AttendanceRow, AttendanceView } from '../shared/attendance'

const say = wordsFrom(catalogue)
const FIGURES = { admitted: 'box-office.admitted', countedIn: 'box-office.headcount-in', stars: 'festival.stars' } as const
type Figure = keyof typeof FIGURES
type Read = { answer: MeasureAnswer, values: Map<string, number> | null }
const TOTAL = 'total'

async function read(figure: Figure, query: MeasureQuery): Promise<Read> {
  const answer = await readMeasure(FIGURES[figure], query).catch((): MeasureAnswer => ({ state: 'unavailable', reason: 'failed' }))
  if (answer.state !== 'ok') return { answer, values: null }
  const key = query.by[0]
  return { answer, values: new Map(answer.rows.map(r => [key ? r.keys[key] ?? TOTAL : TOTAL, r.value])) }
}

type Reads = Record<Figure, Map<string, number> | null>

async function readAll(base: Omit<MeasureQuery, 'by'>, by: Breakdown[]): Promise<{ reads: Reads, doors: Read['answer'] }> {
  const [admitted, countedIn, stars] = await Promise.all((Object.keys(FIGURES) as Figure[]).map(f => read(f, { ...base, by })))
  return { reads: { admitted: admitted!.values, countedIn: countedIn!.values, stars: stars!.values }, doors: admitted!.answer }
}

const rowOf = (key: string, label: string, reads: Reads): AttendanceRow => ({
  key,
  label,
  admitted: reads.admitted ? reads.admitted.get(key) ?? 0 : null,
  countedIn: reads.countedIn ? reads.countedIn.get(key) ?? 0 : null,
  stars: reads.stars ? reads.stars.get(key) ?? 0 : null,
})

async function labels(table: 'core_spaces' | 'core_productions', ids: string[]): Promise<Map<string, string>> {
  const column = table === 'core_spaces' ? 'name' : 'title'
  const rows = await all<{ id: string, label: string }>(`SELECT id, ${column} AS label FROM ${table} WHERE id IN (SELECT value FROM json_each(?))`, JSON.stringify(ids))
  return new Map(rows.map(r => [r.id, r.label]))
}

const byLabel = (a: AttendanceRow, b: AttendanceRow) => a.label.localeCompare(b.label, 'en-GB')
const keysOf = (reads: Reads) => [...new Set(Object.values(reads).flatMap(m => m ? [...m.keys()] : []))].filter(k => k !== 'none')

async function named(reads: Reads, table: 'core_spaces' | 'core_productions'): Promise<AttendanceRow[]> {
  const keys = keysOf(reads)
  const names = await labels(table, keys)
  return keys.map(k => rowOf(k, names.get(k) ?? k, reads)).sort(byLabel)
}

/** Collections add up their productions' rows; a production in two collections counts in both. */
async function collected(productions: AttendanceRow[]): Promise<AttendanceRow[]> {
  const chips = await collectionsFor(productions.map(p => p.key))
  const by = new Map<string, AttendanceRow>()
  const add = (a: number | null, b: number | null) => (a === null || b === null ? null : a + b)
  for (const p of productions) {
    for (const c of chips.get(p.key) ?? []) {
      const was = by.get(c.id) ?? { key: c.id, label: c.name, admitted: p.admitted === null ? null : 0, countedIn: p.countedIn === null ? null : 0, stars: p.stars === null ? null : 0 }
      by.set(c.id, { ...was, admitted: add(was.admitted, p.admitted), countedIn: add(was.countedIn, p.countedIn), stars: add(was.stars, p.stars) })
    }
  }
  return [...by.values()].sort(byLabel)
}

const doorsOf = (answer: MeasureAnswer): AttendanceView['doors'] => answer.state === 'ok' ? 'ok' : answer.state === 'unavailable' && answer.reason === 'module-off' ? 'module-off' : 'unavailable'

export async function attendanceOf(row: FestivalRow): Promise<AttendanceView> {
  const season = await seasonById(row.seasonId)
  const days = (await daysOf(row.id)).map(d => d.operatingDay).filter(d => d >= season.startsOn && d <= season.endsOn)
  const empty = { day: [], space: [], collection: [], production: [] }
  const blank = { key: TOTAL, label: say('festival.attendance.total'), admitted: null, countedIn: null, stars: null }
  if (!days.length) return { festivalId: row.id, festival: season.name, from: null, to: null, doors: 'unavailable', tables: empty, total: blank }
  const base = { from: days[0]!, to: days.at(-1)!, scope: { season: row.seasonId } }
  const [total, byDay, bySpace, byProduction] = await Promise.all([readAll(base, []), readAll(base, ['day']), readAll(base, ['space']), readAll(base, ['production'])])
  const production = await named(byProduction.reads, 'core_productions')
  const tables: Record<AttendanceBreakdown, AttendanceRow[]> = {
    day: days.map(d => rowOf(d, d, byDay.reads)),
    space: await named(bySpace.reads, 'core_spaces'),
    collection: await collected(production),
    production,
  }
  return { festivalId: row.id, festival: season.name, from: base.from, to: base.to, doors: doorsOf(total.doors), tables, total: rowOf(TOTAL, blank.label, total.reads) }
}
