// Rules E3 to E7 (PP-07, PP-10, PP-11): deciding an entry, by a programmer or by a call's review. Accepting makes the draft
// production in the same unit as the entry's change, guarded on its state, so pressing twice makes one.
import { all, nowMs, refuse } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import type { UnitView } from '#kit'
import { createProduction, deletePerformance } from '#modules/core'
import type { CreditInput } from '#modules/core'
import { pencilsToDrafts, rubOut } from './pencils'
import { clearLineUp, leaveLineUps, lineUpPencilsToActs } from './line-ups'
import { raiseVersion, touchAt } from './plans'
import type { EntryRow, Plan } from './plans'

const CANDIDATE = { code: 'programme-planning.entry.decided', reason: 'This entry has already been decided.', remedy: 'Reload the page to see what was decided.' }

function decided(unit: UnitView, entry: EntryRow, sql: string, params: unknown[]) {
  unit.add({ sql: `UPDATE programme_planning_entries SET ${sql}, updated_at = ? WHERE id = ? AND state = 'candidate'`, params: [...params, nowMs(), entry.id] }).expect(1, CANDIDATE)
}

/** E4: the draft production from the entry's details, its first-option pencils made drafts, then the entry accepted and announced. */
export async function accept(unit: UnitView, plan: Plan, entry: EntryRow, how: { version: number, credits?: CreditInput[] }): Promise<string> {
  if (entry.state !== 'candidate') refuse(CANDIDATE.code, CANDIDATE.reason, { status: 409, remedy: CANDIDATE.remedy })
  touchAt(unit, plan, how.version)
  const productionId = await createProduction(unit, {
    title: entry.title, kind: entry.kind, seasonId: plan.seasonId, categoryTermId: entry.categoryTermId ?? undefined,
    runningMinutes: entry.minutes ?? undefined, collectionIds: JSON.parse(entry.collectionIds) as string[], credits: how.credits ?? [],
  })
  await lineUpPencilsToActs(unit, entry, productionId)
  await pencilsToDrafts(unit, entry, productionId)
  decided(unit, entry, 'state = \'accepted\', production_id = ?, decided_at = ?', [productionId, nowMs()])
  unit.audit({ action: 'state', record: ['programme-planning.entry', entry.id], detail: { from: 'candidate', to: 'accepted', productionId } })
  unit.announce('programme-planning.entry.accepted', {
    entryId: entry.id, seasonId: plan.seasonId, productionId, applicantAccountId: entry.applicantAccountId, companyId: entry.companyId, rightsStatus: entry.rightsStatus,
  }, { record: ['programme-planning.entry', entry.id] })
  return productionId
}

/** E5: a candidate declined. Its pencils go with it. */
export function decline(unit: UnitView, plan: Plan, entry: EntryRow, how: { version: number, reason?: 'staff' | 'call' }): void {
  const { version, reason = 'staff' } = how
  if (entry.state !== 'candidate') refuse(CANDIDATE.code, CANDIDATE.reason, { status: 409, remedy: CANDIDATE.remedy })
  touchAt(unit, plan, version)
  rubOut(unit, entry.id)
  decided(unit, entry, 'state = \'declined\', decided_at = ?', [nowMs()])
  unit.audit({ action: 'state', record: ['programme-planning.entry', entry.id], detail: { from: 'candidate', to: 'declined' } })
  unit.announce('programme-planning.entry.declined', { entryId: entry.id, reason }, { record: ['programme-planning.entry', entry.id] })
}

/** E6 and E7: withdrawn by a programmer. An accepted entry's draft placements go with it; a scheduled one stops it. */
export async function withdraw(unit: UnitView, plan: Plan, entry: EntryRow, how: { version: number, reason?: 'staff' | 'applicant' }): Promise<void> {
  const { version, reason = 'staff' } = how
  if (entry.state !== 'candidate' && entry.state !== 'accepted')
    refuse('programme-planning.entry.not-live', 'This entry is no longer on the board.', { status: 409 })
  const placed = await all<{ performance_id: string, state: string }>(`SELECT pl.performance_id, p.state FROM programme_planning_placements pl JOIN core_performances p ON p.id = pl.performance_id
    WHERE pl.entry_id = ? AND pl.line_up_item_id IS NULL`, entry.id)
  const live = placed.filter(p => p.state === 'scheduled').length
  if (live) refuse('programme-planning.entry.scheduled', live === 1 ? 'One of its performances is scheduled.' : `${live} of its performances are scheduled.`, { status: 409, remedy: 'Cancel them from the production first, which tells everyone they reach.' })
  touchAt(unit, plan, version)
  const drafts = placed.filter(p => p.state === 'draft')
  if (drafts.length) {
    unit.add({ sql: 'DELETE FROM programme_planning_placements WHERE entry_id = ? AND line_up_item_id IS NULL AND performance_id IN (SELECT id FROM core_performances WHERE state = \'draft\')', params: [entry.id] })
      .expect(drafts.length, { code: 'programme-planning.plan.changed', reason: 'Someone else changed the plan just now.' })
    for (const p of drafts) {
      clearLineUp(unit, p.performance_id)
      await deletePerformance(unit, p.performance_id)
    }
  }
  await leaveLineUps(unit, entry.id)
  rubOut(unit, entry.id)
  unit.add({ sql: 'UPDATE programme_planning_entries SET state = \'withdrawn\', withdrawn_reason = ?, decided_at = coalesce(decided_at, ?), updated_at = ? WHERE id = ? AND state = ?', params: [reason, nowMs(), nowMs(), entry.id, entry.state] })
    .expect(1, CANDIDATE)
  unit.audit({ action: 'state', record: ['programme-planning.entry', entry.id], detail: { from: entry.state, to: 'withdrawn' } })
  unit.announce('programme-planning.entry.withdrawn', { entryId: entry.id, reason }, { record: ['programme-planning.entry', entry.id] })
}

const ERASED_CANDIDATES = `SELECT id FROM programme_planning_entries WHERE state = 'candidate' AND applicant_account_id IN (${accountScopeSql('?1')})`

/** E6: an erased applicant's candidates withdrawn, pencils first, in the erasure's unit. A closed plan's are left as they are. */
export async function withdrawErased(unit: UnitView, accountId: string): Promise<void> {
  const entries = await all<{ id: string, planId: string }>(`SELECT e.id, e.plan_id AS planId FROM programme_planning_entries e JOIN programme_planning_plans p ON p.id = e.plan_id
    WHERE e.id IN (${ERASED_CANDIDATES}) AND p.state <> 'closed'`, accountId)
  for (const planId of new Set(entries.map(e => e.planId))) raiseVersion(unit, planId)
  for (const { id } of entries) {
    rubOut(unit, id)
    unit.add({ sql: 'UPDATE programme_planning_entries SET state = \'withdrawn\', withdrawn_reason = \'applicant\', decided_at = ?, updated_at = ? WHERE id = ? AND state = \'candidate\'', params: [nowMs(), nowMs(), id] })
    unit.audit({ action: 'state', record: ['programme-planning.entry', id], detail: { from: 'candidate', to: 'withdrawn', reason: 'applicant' } })
    unit.announce('programme-planning.entry.withdrawn', { entryId: id, reason: 'applicant' }, { record: ['programme-planning.entry', id] })
  }
}

/** E8: the accepted entry of a production core cancelled is withdrawn; its placements stay as history. */
export async function productionCancelled(unit: UnitView, productionId: string): Promise<void> {
  const entries = await all<{ id: string, planId: string }>(`SELECT e.id, e.plan_id AS planId FROM programme_planning_entries e JOIN programme_planning_plans p ON p.id = e.plan_id
    WHERE e.production_id = ? AND e.state = 'accepted' AND p.state <> 'closed'`, productionId)
  for (const { id, planId } of entries) {
    raiseVersion(unit, planId)
    unit.add({ sql: 'UPDATE programme_planning_entries SET state = \'withdrawn\', withdrawn_reason = \'production-cancelled\', updated_at = ? WHERE id = ? AND state = \'accepted\'', params: [nowMs(), id] })
    unit.audit({ action: 'state', record: ['programme-planning.entry', id], detail: { from: 'accepted', to: 'withdrawn', reason: 'production-cancelled' } })
    unit.announce('programme-planning.entry.withdrawn', { entryId: id, reason: 'production-cancelled' }, { record: ['programme-planning.entry', id] })
  }
}
