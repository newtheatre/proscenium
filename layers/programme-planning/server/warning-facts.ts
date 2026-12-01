// What the board's warnings read besides occupancy (W4, W6, W7, W8, W10, W11): each placement's entry
// and people, each board space's changeover and features, and the plan's acknowledgements.
import { all } from '#kit'
import { changeoverMinutes } from '../shared/spaces'
import type { NeedLevel, WindowKind } from '../shared/entry'
import { inUse } from './people'
import { changeoverRule } from './spaces'

const MINUTE = 60_000 // not-policy: a minute in milliseconds

export interface PlacedFacts {
  entryId: string
  /** The performance's own start and end, core's. */
  from: number
  to: number
  /** W7: the entry's people and, once accepted, the accounts credited on this performance; a host's acts' too. */
  people: string[]
  getInMs: number
  getOutMs: number
  minutesMs: number | null
  windows: { id: string, kind: WindowKind, from: number, to: number }[]
  needs: { termId: string, level: NeedLevel, label: string }[]
}
export interface SpaceRule { changeoverMs: number, features: ReadonlySet<string> }

// An entry's people and the accounts credited on its production (for one performance, or all), as one list of account ids.
const peopleOf = (entry: string, performance: string) => `SELECT ep.account_id FROM programme_planning_entry_people ep WHERE ep.entry_id = ${entry} AND ${inUse('ep')}
  UNION SELECT c.account_id FROM core_production_credits c JOIN programme_planning_entries x ON x.id = ${entry} WHERE c.production_id = x.production_id AND c.account_id IS NOT NULL
    AND (c.performance_id IS NULL OR c.performance_id = ${performance})`

type FactRow = { id: string, entryId: string, from: number, to: number, getIn: number, getOut: number, minutes: number | null, people: string }

/** Every placement of the plan, by its performance id, with its entry's get-in, get-out, windows, needs and people, and its acts' people (PP-18). */
export async function placedFacts(planId: string): Promise<Map<string, PlacedFacts>> {
  const rows = await all<FactRow>(`SELECT pl.performance_id AS id, e.id AS entryId,
      perf.starts_at AS "from", perf.ends_at AS "to", e.get_in_minutes AS getIn, e.get_out_minutes AS getOut, coalesce(p.running_minutes, e.minutes) AS minutes,
      (SELECT json_group_array(DISTINCT account_id) FROM (${peopleOf('e.id', 'pl.performance_id')}
        UNION SELECT ep.account_id FROM programme_planning_placements act JOIN core_performance_line_ups lu ON lu.id = act.line_up_item_id
          JOIN programme_planning_entry_people ep ON ep.entry_id = act.entry_id WHERE act.performance_id = pl.performance_id AND ${inUse('ep')})) AS people
    FROM programme_planning_placements pl JOIN programme_planning_entries e ON e.id = pl.entry_id JOIN core_performances perf ON perf.id = pl.performance_id
      LEFT JOIN core_productions p ON p.id = e.production_id
    WHERE e.plan_id = ? AND pl.line_up_item_id IS NULL`, planId)
  return withEntryFacts(planId, rows)
}

/** The plan's pencils that take a space of their own, by pencil id, with the same facts as a placement. A line-up pencil takes its host's. */
export async function pencilFacts(planId: string): Promise<Map<string, PlacedFacts>> {
  const rows = await all<FactRow>(`SELECT c.id, e.id AS entryId, c.starts_at AS "from", c.ends_at AS "to", e.get_in_minutes AS getIn, e.get_out_minutes AS getOut, e.minutes,
      (SELECT json_group_array(DISTINCT account_id) FROM (${peopleOf('e.id', 'NULL')})) AS people
    FROM programme_planning_pencils c JOIN programme_planning_entries e ON e.id = c.entry_id WHERE e.plan_id = ? AND c.line_up_of IS NULL`, planId)
  return withEntryFacts(planId, rows)
}

async function withEntryFacts(planId: string, rows: FactRow[]): Promise<Map<string, PlacedFacts>> {
  const inPlan = 'SELECT id FROM programme_planning_entries WHERE plan_id = ?'
  const windows = await all<{ entryId: string, id: string, kind: WindowKind, from: number, to: number }>(`SELECT entry_id AS entryId, id, kind, starts_at AS "from", ends_at AS "to"
    FROM programme_planning_entry_windows WHERE entry_id IN (${inPlan}) ORDER BY starts_at`, planId)
  const needs = await all<{ entryId: string, termId: string, level: NeedLevel, label: string }>(`SELECT n.entry_id AS entryId, n.term_id AS termId, n.level, t.label
    FROM programme_planning_entry_needs n JOIN core_terms t ON t.id = n.term_id WHERE n.entry_id IN (${inPlan}) ORDER BY n.level DESC, lower(t.label)`, planId)
  const of = <T extends { entryId: string }>(list: T[], entryId: string) => list.filter(x => x.entryId === entryId)
  return new Map(rows.map(r => [r.id, {
    entryId: r.entryId,
    from: r.from,
    to: r.to,
    people: JSON.parse(r.people) as string[],
    getInMs: r.getIn * MINUTE,
    getOutMs: r.getOut * MINUTE,
    minutesMs: r.minutes ? r.minutes * MINUTE : null,
    windows: of(windows, r.entryId).map(({ entryId: _, ...w }) => w),
    needs: of(needs, r.entryId).map(({ entryId: _, ...n }) => n),
  }]))
}

/** Each space's changeover in effect (W4) and the features it offers (W8). */
export async function spaceRules(spaceIds: readonly string[]): Promise<Map<string, SpaceRule>> {
  const rule = await changeoverRule()
  const profiles = await all<{ spaceId: string, changeover: number | null, features: string | null }>(`SELECT s.value AS spaceId, pf.changeover_minutes AS changeover,
      (SELECT json_group_array(f.term_id) FROM programme_planning_space_features f WHERE f.space_id = s.value) AS features
    FROM json_each(?) s LEFT JOIN programme_planning_space_profiles pf ON pf.space_id = s.value`, JSON.stringify(spaceIds))
  return new Map(profiles.map(p => [p.spaceId, {
    changeoverMs: changeoverMinutes(p.changeover, rule.fallback, rule.turnaround) * MINUTE,
    features: new Set(p.features ? JSON.parse(p.features) as string[] : []),
  }]))
}

/** W11: the plan's standing acknowledgements, by warning key: the latest row for a key wins. */
export async function acknowledged(planId: string): Promise<Map<string, { note: string | null }>> {
  const rows = await all<{ key: string, withdrawn: number, note: string | null }>(`SELECT warning_key AS "key", withdrawn, note FROM programme_planning_acknowledgements a
    WHERE plan_id = ? AND created_at = (SELECT max(created_at) FROM programme_planning_acknowledgements b WHERE b.plan_id = a.plan_id AND b.warning_key = a.warning_key)
    ORDER BY created_at, id`, planId)
  const out = new Map<string, { note: string | null }>()
  for (const r of rows) {
    if (r.withdrawn) out.delete(r.key)
    else out.set(r.key, { note: r.note })
  }
  return out
}
