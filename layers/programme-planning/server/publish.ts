// Rules U1 to U7 (PP-05, PP-06): the publish review and the publish. The review's warnings come from
// the board's own function (W13); publishing schedules every draft placement or none, and sells nothing.
import { all, nowMs, refuse, theatreTimeZone, useSetting } from '#kit'
import type { Actor, UnitOfWork } from '#kit'
import { publishingNeeds, publishProduction, schedulePerformances, turnaroundMs } from '#modules/core'
import { occupancy } from '#modules/occupancy'
import type { Warning } from '../shared/warnings'
import { touchAt } from './plans'
import type { Plan } from './plans'
import { peopleToTell } from './notices'
import { contextsFor } from './warning-context'
import { warningsIn } from './warnings'

const WINDOW = 31 * 86_400_000 // not-policy: occupancy's own bound on one read (O3)

export interface DraftPlacement { performanceId: string, entryId: string, title: string, productionId: string, spaceId: string, space: string, exclusive: boolean, startsAt: number, endsAt: number, warnings: Warning[] }
export interface Review {
  version: number
  count: number
  drafts: DraftPlacement[]
  /** Productions publishing makes public (when the plan says so), and those that stay drafts with what they still need. */
  productions: { publish: { id: string, title: string }[], stay: { id: string, title: string, needs: string[] }[] }
  /** The acts' people the scheduled slots will be told to, at once or when the programmer presses Tell acts (N1, N5). */
  told: { people: number, manual: boolean }
}

function draftsOf(plan: Plan) {
  return all<Omit<DraftPlacement, 'warnings' | 'exclusive'> & { exclusive: number }>(`SELECT pl.performance_id AS performanceId, e.id AS entryId, coalesce(pr.title, e.title) AS title, p.production_id AS productionId,
      p.space_id AS spaceId, s.name AS space, s.exclusive, p.starts_at AS startsAt, p.ends_at AS endsAt
    FROM programme_planning_placements pl JOIN programme_planning_entries e ON e.id = pl.entry_id JOIN core_performances p ON p.id = pl.performance_id
      JOIN core_spaces s ON s.id = p.space_id JOIN core_productions pr ON pr.id = p.production_id
    WHERE e.plan_id = ? AND p.state = 'draft' AND pl.line_up_item_id IS NULL ORDER BY p.starts_at, s.name, p.id`, plan.id)
}

/** A draft read in two months keeps what each read found, once each. */
const merged = (had: Warning[] = [], more: Warning[]) => [...had, ...more.filter(w => !had.some(h => h.key === w.key))]

/** Each draft's warnings, read a space and a month at a time from the occupancy service. */
async function withWarnings(plan: Plan, drafts: Awaited<ReturnType<typeof draftsOf>>, actor: Actor): Promise<DraftPlacement[]> {
  const gap = await turnaroundMs()
  const spaces = [...new Map(drafts.map(d => [d.spaceId, { id: d.spaceId, exclusive: d.exclusive }])).values()]
  const contexts = await contextsFor(plan.id, spaces, actor)
  const found = new Map<string, Warning[]>()
  for (const { id: spaceId } of spaces) {
    const here = drafts.filter(d => d.spaceId === spaceId)
    for (let from = here[0]!.startsAt; from <= here.at(-1)!.startsAt; from += WINDOW) {
      const [space] = await occupancy({ spaceIds: [spaceId], from: from - gap, to: Math.min(from + WINDOW, here.at(-1)!.endsAt + gap) }, actor)
      for (const [id, list] of warningsIn(space?.items ?? [], contexts.get(spaceId)!)) if (here.some(d => d.performanceId === id)) found.set(id, merged(found.get(id), list))
    }
  }
  return drafts.map(d => ({ ...d, exclusive: !!d.exclusive, warnings: found.get(d.performanceId) ?? [] }))
}

async function productionsOf(plan: Plan, drafts: DraftPlacement[]): Promise<Review['productions']> {
  const out: Review['productions'] = { publish: [], stay: [] }
  if (!plan.publishProductions || !drafts.length) return out
  const rows = await all<{ id: string, title: string }>(`SELECT DISTINCT pr.id, pr.title FROM programme_planning_entries e JOIN core_productions pr ON pr.id = e.production_id
    WHERE e.plan_id = ? AND pr.state = 'draft' AND EXISTS (SELECT 1 FROM programme_planning_placements pl WHERE pl.entry_id = e.id) ORDER BY lower(pr.title)`, plan.id)
  for (const r of rows) {
    const needs = await publishingNeeds(r.id)
    if (needs.length) out.stay.push({ ...r, needs: needs.map(n => n.sentence) })
    else out.publish.push(r)
  }
  return out
}

/** U2: what publishing will schedule, what stops it, what it makes public and how many people it tells. */
export async function reviewOf(plan: Plan, actor: Actor): Promise<Review> {
  const drafts = await withWarnings(plan, await draftsOf(plan), actor)
  const told = { people: await peopleToTell([...new Set(drafts.map(d => d.entryId))]), manual: await useSetting('programme-planning.notices.send') === 'manual' }
  return { version: plan.version, count: drafts.length, drafts, productions: await productionsOf(plan, drafts), told }
}

async function described() {
  const clock = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: await theatreTimeZone() }) // not-policy: a refusal's date and time
  return (d: DraftPlacement) => `${d.title}, ${clock.format(d.startsAt)} in ${d.space}`
}

/** U3 to U5: every draft placement scheduled in one unit, or nothing, against the version and count reviewed. */
export async function publish(unit: UnitOfWork, plan: Plan, input: { version: number, count: number }, actor: Actor): Promise<number> {
  if (plan.state === 'closed') refuse('programme-planning.plan.closed', 'This plan is closed.', { status: 409, remedy: 'Reopen the plan to publish it.' })
  const review = await reviewOf(plan, actor)
  if (review.count !== input.count || plan.version !== input.version)
    refuse('programme-planning.publish.changed', `You reviewed ${input.count}; there are now ${review.count}.`, { status: 409, remedy: 'The plan changed since you opened the review. Look again, then publish.' })
  if (!review.count) refuse('programme-planning.publish.nothing', 'There is nothing to publish.', { status: 409, remedy: 'Place a show on the board first.' })
  const limit = await useSetting('core.units.set-rows-limit') as number
  if (review.count > limit)
    refuse('programme-planning.publish.too-many', `${review.count} performances are more than one publish can take.`, { status: 422, remedy: 'Publish a day at a time once that is built; until then, ask an administrator.' })
  const say = await described()
  const stopped = review.drafts.filter(d => d.warnings.some(w => w.hard))
  if (stopped.length) refuse('programme-planning.publish.clashes', stopped.length === 1 ? '1 performance cannot be scheduled.' : `${stopped.length} performances cannot be scheduled.`, { status: 409, remedy: `Move or remove: ${stopped.map(say).join('; ')}.` })
  touchAt(unit, plan, input.version)
  const { scheduled, refused } = await schedulePerformances(unit, review.drafts.map(d => d.performanceId))
  if (refused.length) {
    const byId = new Map(review.drafts.map(d => [d.performanceId, d]))
    refuse('programme-planning.publish.refused', refused.length === 1 ? '1 performance cannot be scheduled.' : `${refused.length} performances cannot be scheduled.`, { status: 409, remedy: `Nothing was changed. ${refused.map(r => `${say(byId.get(r.id)!)}: ${r.reason}`).join('; ')}.` })
  }
  for (const p of review.productions.publish) await publishProduction(unit, p.id)
  const at = nowMs()
  unit.add({ sql: 'UPDATE programme_planning_plans SET state = \'published\', published_at = ?, published_by = ? WHERE id = ?', params: [at, actor.accountId ?? null, plan.id] })
  unit.audit({ action: 'state', record: ['programme-planning.plan', plan.id], detail: { from: plan.state, to: 'published', scheduled: scheduled.length } })
  unit.announce('programme-planning.plan.published', { planId: plan.id, seasonId: plan.seasonId, scheduledCount: scheduled.length }, { record: ['programme-planning.plan', plan.id] })
  // N1: the acts are told once this commits, unless the programmer tells them by hand (N5).
  if (await useSetting('programme-planning.notices.send') !== 'manual') unit.enqueue('programme-planning.send-slot-notices', { planId: plan.id, published: true })
  return scheduled.length
}
