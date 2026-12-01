// My plan (part 4, PL-1 to PL-8): a signed-in person's starred performances, by festival. Reads
// follow a merged account through the account scope; every write carries its rule on the statement.
import { all, first, nowMs, refuse, useSetting } from '#kit'
import type { Actor, UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import type { MyPlan } from '../shared/plan'

const SCOPE = accountScopeSql('?1')
const MINE = `e.account_id IN (${SCOPE})`
/** PL-1: a scheduled performance not yet ended, of a published listed production in an announced festival's season. */
const STARRABLE = 'p.state = \'scheduled\' AND p.ends_at > ?2 AND pr.state = \'published\' AND pr.listed = 1 AND f.state = \'announced\''
const FROM_PERFORMANCE = 'FROM core_performances p JOIN core_productions pr ON pr.id = p.production_id JOIN festival_festivals f ON f.season_id = pr.season_id'
const COUNT = `(SELECT count(*) FROM festival_plan_entries e WHERE e.festival_id = f.id AND ${MINE})`

interface Target { festivalId: string, starrable: number }

const signedIn = (actor: Actor) => actor.accountId ?? refuse('core.sign-in-needed', 'Sign in to keep a plan.', { status: 401 })

const fullRefusal = (max: number) => ({ code: 'festival.plan-full', reason: `A plan holds at most ${max} events for one festival.`, remedy: 'Remove an event you no longer want first.' })

/** The performance ids in a person's plan for one festival, in start order. */
export async function planOf(actor: Actor, festivalId: string): Promise<string[]> {
  const rows = await all<{ id: string }>(`SELECT DISTINCT e.performance_id AS id, p.starts_at FROM festival_plan_entries e JOIN core_performances p ON p.id = e.performance_id
    WHERE e.festival_id = ?2 AND ${MINE} ORDER BY p.starts_at, e.performance_id`, signedIn(actor), festivalId)
  return rows.map(r => r.id)
}

async function isStarred(accountId: string, performanceId: string): Promise<boolean> {
  return !!(await first(`SELECT 1 FROM festival_plan_entries e WHERE e.performance_id = ?2 AND ${MINE}`, accountId, performanceId))
}

/** PL-1 and PL-4: stars a performance; starring one already starred changes nothing. */
export async function star(unit: UnitView, actor: Actor, performanceId: string): Promise<void> {
  const accountId = signedIn(actor)
  if (await isStarred(accountId, performanceId)) return
  const at = nowMs()
  const target = await first<Target>(`SELECT f.id AS festivalId, ${STARRABLE} AS starrable ${FROM_PERFORMANCE} WHERE p.id = ?1`, performanceId, at)
  if (!target?.starrable) refuse('festival.not-starrable', 'This event cannot be added to a plan.', { status: 409, remedy: 'Only events still to come in an announced festival can be added.' })
  const max = Number(await useSetting('festival.plan.max-entries'))
  unit.add({
    sql: `INSERT INTO festival_plan_entries (account_id, performance_id, festival_id, came_from, created_at, updated_at)
          SELECT ?1, p.id, f.id, 'star', ?2, ?2 ${FROM_PERFORMANCE} WHERE p.id = ?3 AND ${STARRABLE} AND ${COUNT} < ?4
          ON CONFLICT DO NOTHING`,
    params: [accountId, at, performanceId, max],
  }).expect(1, fullRefusal(max))
  unit.audit({ action: 'create', record: ['festival.festival', target!.festivalId], detail: { performanceId } })
}

/** Unstarring is always allowed (PL-1), including a performance cancelled or ended since. */
export async function unstar(unit: UnitView, actor: Actor, performanceId: string): Promise<void> {
  const accountId = signedIn(actor)
  const row = await first<{ festivalId: string }>(`SELECT e.festival_id AS festivalId FROM festival_plan_entries e WHERE e.performance_id = ?2 AND ${MINE}`, accountId, performanceId)
  if (!row) return
  unit.add({ sql: `DELETE FROM festival_plan_entries AS e WHERE e.performance_id = ?2 AND ${MINE}`, params: [accountId, performanceId] })
  unit.audit({ action: 'delete', record: ['festival.festival', row.festivalId], detail: { performanceId } })
}

/** PL-2: keeps a device plan, as a union up to the limit; events no longer starrable are left out. Running it twice changes nothing. */
export async function keepDevice(unit: UnitView, actor: Actor, festivalId: string, performanceIds: readonly string[]): Promise<void> {
  const accountId = signedIn(actor)
  if (!performanceIds.length) return
  const max = Number(await useSetting('festival.plan.max-entries'))
  unit.add({
    sql: `INSERT INTO festival_plan_entries (account_id, performance_id, festival_id, came_from, created_at, updated_at)
          SELECT ?1, p.id, f.id, 'device', ?2, ?2 FROM json_each(?3) j JOIN core_performances p ON p.id = j.value
            JOIN core_productions pr ON pr.id = p.production_id JOIN festival_festivals f ON f.season_id = pr.season_id
          WHERE f.id = ?4 AND ${STARRABLE} AND NOT EXISTS (SELECT 1 FROM festival_plan_entries e WHERE e.performance_id = p.id AND ${MINE})
          ORDER BY p.starts_at LIMIT max(0, ?5 - (SELECT count(*) FROM festival_plan_entries e WHERE e.festival_id = ?4 AND ${MINE}))
          ON CONFLICT DO NOTHING`,
    params: [accountId, nowMs(), JSON.stringify([...new Set(performanceIds)]), festivalId, max],
  })
  unit.audit({ action: 'create', record: ['festival.festival', festivalId], detail: { fromDevice: performanceIds.length } })
}

/** PL-8: plans go once the retention has passed since their festival's last day, and so do entries whose performance is gone. */
export async function prunePlans(unit: UnitView, today: string, keepForDays: number): Promise<void> {
  unit.add({
    sql: `DELETE FROM festival_plan_entries WHERE festival_id IN (SELECT d.festival_id FROM festival_days d GROUP BY d.festival_id HAVING julianday(?1) - julianday(max(d.operating_day)) > ?2)
      OR NOT EXISTS (SELECT 1 FROM core_performances p WHERE p.id = festival_plan_entries.performance_id)`,
    params: [today, keepForDays],
  })
  unit.audit({ action: 'delete', detail: { pruned: 'plans', keepForDays } })
}

/** A1: each festival a person has starred in, the ones with something still to come first, soonest first; then the rest, latest first. */
export async function myPlans(actor: Actor): Promise<MyPlan[]> {
  if (!actor.accountId) return []
  const at = nowMs()
  const [plans, next] = await Promise.all([
    all<Omit<MyPlan, 'next'>>(`SELECT f.id AS festivalId, s.slug, s.name, f.state,
        (SELECT min(d.operating_day) FROM festival_days d WHERE d.festival_id = f.id) AS firstDay,
        (SELECT max(d.operating_day) FROM festival_days d WHERE d.festival_id = f.id) AS lastDay,
        count(DISTINCT e.performance_id) AS events,
        count(DISTINCT CASE WHEN p.state = 'scheduled' AND p.ends_at > ?2 THEN e.performance_id END) AS toCome
      FROM festival_plan_entries e JOIN festival_festivals f ON f.id = e.festival_id JOIN core_seasons s ON s.id = f.season_id
        JOIN core_performances p ON p.id = e.performance_id
      WHERE ${MINE} AND f.state <> 'draft' GROUP BY f.id`, actor.accountId, at),
    all<{ festivalId: string, title: string, startsAt: number }>(`SELECT e.festival_id AS festivalId, pr.title, min(p.starts_at) AS startsAt
      FROM festival_plan_entries e JOIN core_performances p ON p.id = e.performance_id JOIN core_productions pr ON pr.id = p.production_id
      WHERE ${MINE} AND p.state = 'scheduled' AND p.ends_at > ?2 GROUP BY e.festival_id`, actor.accountId, at),
  ])
  const soonest = new Map(next.map(n => [n.festivalId, { title: n.title, startsAt: n.startsAt }]))
  const coming = plans.filter(p => p.toCome).sort((a, b) => (a.firstDay ?? '').localeCompare(b.firstDay ?? ''))
  const past = plans.filter(p => !p.toCome).sort((a, b) => (b.lastDay ?? '').localeCompare(a.lastDay ?? ''))
  return [...coming, ...past].map(p => ({ ...p, next: soonest.get(p.festivalId) ?? null }))
}

/** A1's entry on My account: how many festivals the person has a plan in. */
export async function myPlanCount(actor: Actor): Promise<number> {
  if (!actor.accountId) return 0
  return (await first<{ n: number }>(`SELECT count(DISTINCT e.festival_id) AS n FROM festival_plan_entries e JOIN festival_festivals f ON f.id = e.festival_id
    WHERE ${MINE} AND f.state <> 'draft'`, actor.accountId))!.n
}
