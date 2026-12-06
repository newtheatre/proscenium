// PP-38: the call's proposals waiting for a decision, by season, for somebody who may decide them. One
// back with its proposer for changes, or on a closed plan, waits on nobody here; one the person is on is theirs to sit out.
import { all, can } from '#kit'
import type { Actor } from '#kit'
import type { ToDecide } from '../shared/plans'
import { callStatus } from './call-status'
import { stageKindSql } from './call-stage'
import { onEntry } from './people'

interface Row { id: string, seasonId: string, seasonSlug: string, seasonName: string }

async function mayDecide(actor: Actor, entryId: string): Promise<boolean> {
  if (!(await can(actor, 'programme-planning.entry.decide', ['programme-planning.entry', entryId])).allowed) return false
  return !actor.accountId || !(await onEntry(entryId, actor.accountId))
}

/** By season; `closing` adds when each season's open call closes, which reads its form and so wants a request. */
export async function proposalsToDecide(actor: Actor, options: { closing: boolean }): Promise<ToDecide[]> {
  const rows = await all<Row>(`SELECT e.id, pl.season_id AS seasonId, s.slug AS seasonSlug, s.name AS seasonName FROM programme_planning_entries e
    JOIN programme_planning_plans pl ON pl.id = e.plan_id JOIN core_seasons s ON s.id = pl.season_id
    WHERE e.state = 'candidate' AND e.source = 'call' AND pl.state <> 'closed' AND coalesce(${stageKindSql('e.source_ref')}, '') <> 'returned'
    ORDER BY s.starts_on, s.id`)
  const out = new Map<string, ToDecide>()
  for (const r of rows) {
    if (!await mayDecide(actor, r.id)) continue
    const season = out.get(r.seasonId) ?? { seasonSlug: r.seasonSlug, seasonName: r.seasonName, count: 0, closesAt: null }
    season.count++
    out.set(r.seasonId, season)
  }
  if (options.closing) {
    for (const [seasonId, season] of out) {
      const call = await callStatus(actor, seasonId)
      season.closesAt = call?.phase === 'open' ? call.closesAt : null
    }
  }
  return [...out.values()]
}
