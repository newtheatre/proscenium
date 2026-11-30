// REP-19 (Reports part 4, FH-45): Front of house's figures for Reports, as aggregates only. Shifts and
// incidents carry their own time, so those with no performance count too unless a performance scope is asked.
import { sql, type SQL } from 'drizzle-orm'
import { nowMs, useDb, type Breakdown, type MeasureQuery, type MeasureRow } from '#kit'
import { dayBounds, dayRule, operatingDayAt } from '#modules/core'
import { ASSIGNMENT_MINUTES, WORKED } from './person-measures'

type Answer = Promise<{ rows: MeasureRow[] } | 'unsupported'>
type Fact = Record<string, string | number | null>
const NONE = 'none'
const PLACE_KEYS: Breakdown[] = ['performance', 'production', 'season', 'venue', 'space', 'day', 'month']
export const SHIFT_KEYS: Breakdown[] = [...PLACE_KEYS, 'front-of-house.duty']
export const INCIDENT_KEYS: Breakdown[] = [...PLACE_KEYS, 'front-of-house.incident-kind', 'front-of-house.severity', 'front-of-house.incident-category']
// Places someone took on the rota, whether or not they came: no-shows are their own figure.
const FILLED = sql`a.state IN ('confirmed', 'release_requested', 'checked_in', 'worked', 'no_show') AND a.shadowing = 0`

/** The scope as a condition on `x` (a shift or incident), its performance `f` and production `pr`; null for one it cannot answer. */
function within(query: MeasureQuery): SQL | null {
  const [kind, id] = Object.entries(query.scope ?? {})[0] ?? []
  const conditions: Record<string, SQL> = {
    performance: sql`x.performance_id = ${id}`,
    production: sql`f.production_id = ${id}`,
    season: sql`pr.season_id = ${id}`,
    collection: sql`f.production_id IN (SELECT production_id FROM core_collection_productions WHERE collection_id = ${id})`,
    venue: sql`coalesce(x.venue_id, f.venue_id) = ${id}`,
    space: sql`coalesce(x.space_id, f.space_id) = ${id}`,
  }
  return kind ? conditions[kind] ?? null : sql`1 = 1`
}

/** Rows of `table x` timed by `at` in the period and scope, with the shared keys, its own and its values. */
async function factsOf(query: MeasureQuery, source: { table: string, at: string, columns: SQL, join?: SQL, where?: SQL }): Promise<(Fact & { day: string })[] | null> {
  const [scope, rule] = [within(query), await dayRule()]
  if (!scope || !rule) return null
  const [start, end] = [(await dayBounds(query.from)).start, (await dayBounds(query.to)).end]
  const rows = await useDb().all<Fact & { at: number }>(sql`SELECT ${sql.raw(`x.${source.at}`)} AS at, x.performance_id AS performance, f.production_id AS production,
      pr.season_id AS season, coalesce(x.venue_id, f.venue_id) AS venue, coalesce(x.space_id, f.space_id) AS space, ${source.columns}
    FROM ${sql.raw(source.table)} x${source.join ?? sql``} LEFT JOIN core_performances f ON f.id = x.performance_id LEFT JOIN core_productions pr ON pr.id = f.production_id
    WHERE ${sql.raw(`x.${source.at}`)} >= ${start} AND ${sql.raw(`x.${source.at}`)} < ${end} AND ${scope}${source.where ? sql` AND ${source.where}` : sql``}`)
  return rows.map(r => ({ ...r, day: operatingDayAt(r.at, rule) }))
}

const keyOf = (fact: Fact & { day: string }, key: Breakdown) => key === 'month' ? fact.day.slice(0, 7) : String(fact[key] ?? NONE) // not-policy: YYYY-MM of a date

/** One row per group of the asked keys, narrowed by the asked filter, each worked out from its facts. */
function grouped(query: MeasureQuery, facts: (Fact & { day: string })[], value: (group: Fact[]) => number): { rows: MeasureRow[] } {
  const groups = new Map<string, { keys: Record<string, string>, facts: Fact[] }>()
  for (const fact of facts) {
    if (query.filter && !query.filter.values.includes(keyOf(fact, query.filter.key))) continue
    const keys = Object.fromEntries(query.by.map(k => [k, keyOf(fact, k)]))
    const id = JSON.stringify(keys)
    const group = groups.get(id) ?? groups.set(id, { keys, facts: [] }).get(id)!
    group.facts.push(fact)
  }
  return { rows: [...groups.values()].map(g => ({ keys: g.keys, value: value(g.facts) })) }
}

const SHIFTS = { table: 'front_of_house_shifts', at: 'call_at', where: sql`x.state IN ('published', 'completed')` }

/** Each published shift's places, those filled, no-shows and minutes worked. */
async function shiftFacts(query: MeasureQuery) {
  const each = (pick: SQL, what: SQL) => sql`(SELECT ${what} FROM front_of_house_assignments a JOIN front_of_house_shifts s ON s.id = a.shift_id WHERE a.shift_id = x.id AND ${pick})`
  return factsOf(query, { ...SHIFTS, columns: sql`x.duty_id AS "front-of-house.duty", x.places AS places, ${each(FILLED, sql`count(*)`)} AS filled,
    ${each(sql`a.state = 'no_show'`, sql`count(*)`)} AS noShows, ${each(WORKED(nowMs()), sql`coalesce(sum(${ASSIGNMENT_MINUTES}), 0)`)} AS minutes` })
}

const total = (field: string) => (group: Fact[]) => Math.round(group.reduce((n, f) => n + Number(f[field] ?? 0), 0))
export type ShiftFigure = 'places' | 'filled' | 'unfilled' | 'noShows' | 'minutes'

export async function readShifts(query: MeasureQuery, figure: ShiftFigure): Answer {
  const facts = await shiftFacts(query)
  if (!facts) return 'unsupported'
  if (figure !== 'unfilled') return grouped(query, facts, total(figure))
  return grouped(query, facts, group => group.reduce((n, f) => n + Math.max(Number(f.places) - Number(f.filled), 0), 0))
}

/** People who worked a shift in each group, each once. */
export async function readVolunteers(query: MeasureQuery): Answer {
  const facts = await factsOf(query, { ...SHIFTS, columns: sql`x.duty_id AS "front-of-house.duty", a.account_id AS person`,
    join: sql` JOIN front_of_house_assignments a ON a.shift_id = x.id JOIN front_of_house_shifts s ON s.id = x.id`, where: sql`${SHIFTS.where} AND ${WORKED(nowMs())}` })
  return facts ? grouped(query, facts, group => new Set(group.map(f => f.person)).size) : 'unsupported'
}

/** Incidents and near misses that happened in the period, never what happened or who was involved. */
export async function readIncidents(query: MeasureQuery): Answer {
  const facts = await factsOf(query, { table: 'front_of_house_incidents', at: 'occurred_at',
    columns: sql`x.kind AS "front-of-house.incident-kind", x.severity AS "front-of-house.severity", x.category_id AS "front-of-house.incident-category"` })
  return facts ? grouped(query, facts, group => group.length) : 'unsupported'
}
