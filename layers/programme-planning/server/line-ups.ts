// PP-18 and rule P5: an accepted entry put into another performance's line-up as a core line-up item,
// with a placement row on the host, each against the version of the plan the screen loaded (P8).
import { z } from 'zod'
import { all, first, nowMs, refuse } from '#kit'
import type { UnitOfWork, UnitView } from '#kit'
import { addLineUpItem, removeLineUpItem } from '#modules/core'
import { requireEntry, touchAt } from './plans'
import type { Plan } from './plans'

export const lineUpInput = z.object({ entryId: z.string(), performanceId: z.string(), version: z.number().int(), after: z.string().nullable().optional() })
export const lineUpRemove = z.object({ version: z.number().int() })

/** P5: the host is a performance of the plan's season, not cancelled, and not the act's own. */
async function requireHost(plan: Plan, performanceId: string, productionId: string): Promise<string> {
  const host = await first<{ id: string, productionId: string }>(`SELECT p.id, p.production_id AS productionId FROM core_performances p JOIN core_productions pr ON pr.id = p.production_id
    WHERE p.id = ? AND pr.season_id = ? AND p.state <> 'cancelled'`, performanceId, plan.seasonId)
  if (!host) refuse('programme-planning.line-up.host', 'That performance is not in this season.', { status: 404, remedy: 'Choose a performance of this season.' })
  if (host!.productionId === productionId) refuse('programme-planning.line-up.own', 'A show cannot join its own performance\'s line-up.', { status: 422, remedy: 'Choose another performance.' })
  return host!.id
}

/** P5: the entry joins the host's line-up, last unless `after` says where. */
export async function addToLineUp(unit: UnitOfWork, plan: Plan, input: z.infer<typeof lineUpInput>): Promise<string> {
  const entry = await requireEntry(plan, input.entryId)
  if (entry.state !== 'accepted' || !entry.productionId)
    refuse('programme-planning.placement.not-accepted', `${entry.title} has not been accepted yet.`, { status: 409, remedy: 'Accept it first, then add it to a line-up.' })
  const hostId = await requireHost(plan, input.performanceId, entry.productionId!)
  touchAt(unit, plan, input.version)
  const itemId = await addLineUpItem(unit, hostId, { productionId: entry.productionId, ...(input.after === undefined ? {} : { after: input.after }) })
  unit.add({ sql: 'INSERT INTO programme_planning_placements (performance_id, entry_id, line_up_item_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)', params: [hostId, entry.id, itemId, nowMs(), nowMs()] })
  unit.audit({ action: 'update', record: ['programme-planning.entry', entry.id], detail: { lineUp: hostId, item: itemId } })
  return itemId
}

/** I-12: the line-up placement and its core item go together. */
export async function removeFromLineUp(unit: UnitOfWork, plan: Plan, itemId: string | undefined, input: z.infer<typeof lineUpRemove>): Promise<void> {
  const row = itemId
    ? await first<{ entryId: string }>(`SELECT pl.entry_id AS entryId FROM programme_planning_placements pl JOIN programme_planning_entries e ON e.id = pl.entry_id
        WHERE pl.line_up_item_id = ? AND e.plan_id = ?`, itemId, plan.id)
    : null
  if (!row) refuse('core.not-found', 'There is no such act in a line-up on this plan.', { status: 404 })
  touchAt(unit, plan, input.version)
  unit.add({ sql: 'DELETE FROM programme_planning_placements WHERE line_up_item_id = ? AND entry_id = ?', params: [itemId, row!.entryId] }).expect(1)
  await removeLineUpItem(unit, itemId!)
  unit.audit({ action: 'update', record: ['programme-planning.entry', row!.entryId], detail: { lineUp: 'removed', item: itemId! } })
}

/** Before a draft host is deleted: the acts placed in its line-up lose their placement rows (core's items go with the performance). */
export function clearLineUp(unit: UnitView, performanceId: string): void {
  unit.add({ sql: 'DELETE FROM programme_planning_placements WHERE performance_id = ? AND line_up_item_id IS NOT NULL', params: [performanceId] })
}

/** E6: a withdrawn entry leaves every line-up it was in. */
export async function leaveLineUps(unit: UnitView, entryId: string): Promise<void> {
  const items = await all<{ id: string }>('SELECT line_up_item_id AS id FROM programme_planning_placements WHERE entry_id = ? AND line_up_item_id IS NOT NULL', entryId)
  if (!items.length) return
  unit.add({ sql: 'DELETE FROM programme_planning_placements WHERE entry_id = ? AND line_up_item_id IS NOT NULL', params: [entryId] }).expect(items.length)
  for (const item of items) await removeLineUpItem(unit, item.id)
}
