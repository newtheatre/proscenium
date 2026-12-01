// Rule U8: a plan closes by itself once its season is `plans.close-after` past its last day, or by hand,
// and a closed board takes no writes. Reopening puts it back as it was: published if it ever was.
import { all, localDate, nowMs, refuse, useSetting } from '#kit'
import type { UnitView } from '#kit'
import { tellBoards } from './live'
import type { Plan } from './plans'

const CHANGED = { code: 'programme-planning.plan.changed', reason: 'Someone else changed the plan just now.', remedy: 'Reload the page and try again.' }

function setState(unit: UnitView, plan: Pick<Plan, 'id' | 'state'>, to: Plan['state'], by: 'hand' | 'season-ended'): void {
  unit.add({ sql: 'UPDATE programme_planning_plans SET state = ?, version = version + 1, updated_at = ? WHERE id = ? AND state = ?', params: [to, nowMs(), plan.id, plan.state] })
    .expect(1, CHANGED)
  unit.audit({ action: 'state', record: ['programme-planning.plan', plan.id], detail: { from: plan.state, to, by } })
  tellBoards(unit, plan.id)
}

export function closePlan(unit: UnitView, plan: Plan): void {
  if (plan.state === 'closed') refuse('programme-planning.plan.closed', 'This plan is already closed.', { status: 409 })
  setState(unit, plan, 'closed', 'hand')
}

export function reopenPlan(unit: UnitView, plan: Plan): void {
  if (plan.state !== 'closed') refuse('programme-planning.plan.not-closed', 'This plan is open.', { status: 409 })
  setState(unit, plan, plan.publishedAt ? 'published' : 'planning', 'hand')
}

/** The daily run: every open plan whose season ended at least `plans.close-after` ago. One reopened after that closes again. */
export async function closeEnded(unit: UnitView): Promise<number> {
  const after = (await useSetting('programme-planning.plans.close-after') as number) * 1000 // not-policy: settings are seconds
  const ended = await all<{ id: string, state: Plan['state'] }>(`SELECT p.id, p.state FROM programme_planning_plans p JOIN core_seasons s ON s.id = p.season_id
    WHERE p.state <> 'closed' AND s.ends_on <= ? ORDER BY p.id`, await localDate(nowMs() - after))
  for (const plan of ended) setState(unit, plan, 'closed', 'season-ended')
  return ended.length
}
