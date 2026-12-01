// PD-46 (R3-25): who on a team is under 18, from core's ageStatuses only, and for leads only
// (team.manage on the production), so it never reaches a credit, an export or the rest of the team.
import { can, theatreTimeZone, useSetting } from '#kit'
import type { Actor } from '#kit'
import { instantOfLocal, localDateOf } from '#kit/clock'
import { ageStatuses } from '#modules/core'
import type { ScheduleEntry, TeamRow } from '../shared/productions'

export async function seesAges(actor: Actor, productionId: string): Promise<boolean> {
  return !!(await can(actor, 'productions.team.manage', ['core.production', productionId])).allowed
}

/** The accounts among `team` that core says are under 18 on `on` (today when absent). */
export async function underEighteen(team: Pick<TeamRow, 'accountId'>[], on?: string): Promise<string[]> {
  const ids = [...new Set(team.map(m => m.accountId))]
  if (!ids.length) return []
  const ages = await ageStatuses(ids, on)
  return ids.filter(id => ages.get(id) === 'under-18')
}

/** For leads: each performance that ends after core.under-18.latest-finish on its day names who is under 18 that day. */
export async function markLateFinishes(entries: ScheduleEntry[], team: TeamRow[]): Promise<ScheduleEntry[]> {
  const finish = await useSetting('core.under-18.latest-finish') as string | null
  if (!finish || !team.length) return entries
  const zone = await theatreTimeZone()
  const byDay = new Map<string, string[]>()
  const out: ScheduleEntry[] = []
  for (const e of entries) {
    const date = localDateOf(e.at, zone)
    if (e.kind !== 'performance' || !e.endsAt || e.endsAt <= instantOfLocal(date, finish, zone)) {
      out.push(e)
      continue
    }
    if (!byDay.has(date)) byDay.set(date, await underEighteen(team, date))
    const young = new Set(byDay.get(date))
    const names = [...new Set(team.filter(m => young.has(m.accountId)).map(m => m.name))]
    out.push(names.length ? { ...e, underEighteen: names } : e)
  }
  return out
}
