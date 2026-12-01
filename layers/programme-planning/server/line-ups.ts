// PP-18 and rule P5: an accepted entry put into another performance's line-up as a core line-up item,
// with a placement row on the host, each against the version of the plan the screen loaded (P8).
import { z } from 'zod'
import { all, first, newId, nowMs, refuse } from '#kit'
import type { UnitOfWork, UnitView } from '#kit'
import { addLineUpItem, removeLineUpItem } from '#modules/core'
import { requireEntry, touchAt } from './plans'
import type { EntryRow, Plan } from './plans'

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

/** P5: an accepted entry joins the host's line-up, last unless `after` says where; a candidate is pencilled into it. */
export async function joinLineUp(unit: UnitOfWork, plan: Plan, input: z.infer<typeof lineUpInput>): Promise<{ itemId: string } | { pencilId: string }> {
  const entry = await requireEntry(plan, input.entryId)
  if (entry.state === 'candidate') return { pencilId: await pencilInLineUp(unit, plan, entry, input) }
  if (entry.state !== 'accepted' || !entry.productionId)
    refuse('programme-planning.placement.not-accepted', `${entry.title} has been decided.`, { status: 409, remedy: 'Only a candidate or an accepted entry can join a line-up.' })
  return { itemId: await addToLineUp(unit, plan, entry, input) }
}

async function addToLineUp(unit: UnitOfWork, plan: Plan, entry: EntryRow, input: z.infer<typeof lineUpInput>): Promise<string> {
  const hostId = await requireHost(plan, input.performanceId, entry.productionId!)
  touchAt(unit, plan, input.version)
  const itemId = await addLineUpItem(unit, hostId, { productionId: entry.productionId, ...(input.after === undefined ? {} : { after: input.after }) })
  // Put back before it was told it was out: the placement takes the new item and keeps what was told.
  unit.add({
    sql: `INSERT INTO programme_planning_placements (performance_id, entry_id, line_up_item_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
          ON CONFLICT (performance_id, entry_id) DO UPDATE SET line_up_item_id = excluded.line_up_item_id, updated_at = excluded.updated_at WHERE programme_planning_placements.line_up_item_id IS NOT NULL`,
    params: [hostId, entry.id, itemId, nowMs(), nowMs()],
  }).expect(1)
  unit.audit({ action: 'update', record: ['programme-planning.entry', entry.id], detail: { lineUp: hostId, item: itemId } })
  return itemId
}

/** P1 and P5: the pencil holds the host's times so its people show busy then; it never takes the space. */
async function pencilInLineUp(unit: UnitOfWork, plan: Plan, entry: EntryRow, input: z.infer<typeof lineUpInput>): Promise<string> {
  const hostId = await requireHost(plan, input.performanceId, '')
  touchAt(unit, plan, input.version)
  const id = newId('pppc')
  unit.add({
    sql: `INSERT INTO programme_planning_pencils (id, entry_id, space_id, starts_at, ends_at, line_up_of, created_at, updated_at)
          SELECT ?, ?, space_id, starts_at, ends_at, id, ?, ? FROM core_performances
          WHERE id = ? AND NOT EXISTS (SELECT 1 FROM programme_planning_pencils WHERE entry_id = ? AND line_up_of = ?)`,
    params: [id, entry.id, nowMs(), nowMs(), hostId, entry.id, hostId],
  }).expect(1, { code: 'programme-planning.line-up.pencilled', reason: `${entry.title} is already pencilled into that line-up.`, remedy: 'Choose another performance.' })
  unit.audit({ action: 'update', record: ['programme-planning.entry', entry.id], detail: { pencil: id, lineUp: hostId } })
  return id
}

/** E4: on acceptance each first-option line-up pencil whose host still stands becomes an act in that line-up. */
export async function lineUpPencilsToActs(unit: UnitView, entry: EntryRow, productionId: string): Promise<void> {
  const hosts = await all<{ host: string }>(`SELECT c.line_up_of AS host FROM programme_planning_pencils c JOIN core_performances p ON p.id = c.line_up_of
    WHERE c.entry_id = ? AND c.option = 1 AND p.state <> 'cancelled' ORDER BY c.starts_at, c.id`, entry.id)
  for (const { host } of hosts) {
    const itemId = await addLineUpItem(unit, host, { productionId, name: entry.title })
    unit.add({ sql: 'INSERT INTO programme_planning_placements (performance_id, entry_id, line_up_item_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)', params: [host, entry.id, itemId, nowMs(), nowMs()] })
  }
}

/** I-12: the line-up placement and its core item go together. */
export async function removeFromLineUp(unit: UnitOfWork, plan: Plan, itemId: string | undefined, input: z.infer<typeof lineUpRemove>): Promise<void> {
  const row = itemId
    ? await first<{ entryId: string, told: string | null }>(`SELECT pl.entry_id AS entryId, pl.told_fingerprint AS told FROM programme_planning_placements pl JOIN programme_planning_entries e ON e.id = pl.entry_id
        WHERE pl.line_up_item_id = ? AND e.plan_id = ?`, itemId, plan.id)
    : null
  if (!row) refuse('core.not-found', 'There is no such act in a line-up on this plan.', { status: 404 })
  touchAt(unit, plan, input.version)
  // N3, N7: an act already told keeps its placement, now pointing at no item, until it is told it is out.
  unit.add(row!.told === null
    ? { sql: 'DELETE FROM programme_planning_placements WHERE line_up_item_id = ? AND entry_id = ? AND told_fingerprint IS NULL', params: [itemId, row!.entryId] }
    : { sql: 'UPDATE programme_planning_placements SET updated_at = ? WHERE line_up_item_id = ? AND entry_id = ? AND told_fingerprint IS NOT NULL', params: [nowMs(), itemId, row!.entryId] }).expect(1)
  await removeLineUpItem(unit, itemId!)
  unit.audit({ action: 'update', record: ['programme-planning.entry', row!.entryId], detail: { lineUp: 'removed', item: itemId! } })
}

/** Before a draft host is deleted: the acts placed or pencilled in its line-up go (core's items go with the performance). */
export function clearLineUp(unit: UnitView, performanceId: string): void {
  unit.add({ sql: 'DELETE FROM programme_planning_placements WHERE performance_id = ? AND line_up_item_id IS NOT NULL', params: [performanceId] })
  unit.add({ sql: 'DELETE FROM programme_planning_pencils WHERE line_up_of = ?', params: [performanceId] })
}

/** E6: a withdrawn entry leaves every line-up it was in. */
export async function leaveLineUps(unit: UnitView, entryId: string): Promise<void> {
  const items = await all<{ id: string }>('SELECT line_up_item_id AS id FROM programme_planning_placements WHERE entry_id = ? AND line_up_item_id IS NOT NULL', entryId)
  if (!items.length) return
  unit.add({ sql: 'DELETE FROM programme_planning_placements WHERE entry_id = ? AND line_up_item_id IS NOT NULL', params: [entryId] }).expect(items.length)
  for (const item of items) await removeLineUpItem(unit, item.id)
}
