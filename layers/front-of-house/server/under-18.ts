// Under 18s on the rota (FH-56, FH-57; ruling R3-25): read from core each time and never stored, for
// those who run the rota only. A late finish warns and never blocks, as Rehearsals' W7 does.
import { can, theatreTimeZone, useSetting, type Actor } from '#kit'
import { instantOfLocal, localDateOf } from '#kit/clock'
import { ageStatuses } from '#modules/core'

export interface AgeNote { underEighteen?: true, lateFinish?: string }

/** Notes keyed by shift and account, empty for a viewer who does not run this performance's rota. */
export async function ageNotes(
  viewer: Actor,
  performanceId: string,
  shifts: { id: string, callAt: number, endsAt: number }[],
  people: { shift_id: string, account_id: string }[],
): Promise<Map<string, AgeNote>> {
  const out = new Map<string, AgeNote>()
  if (!people.length || !(await can(viewer, 'front-of-house.shift.manage', ['core.performance', performanceId])).allowed) return out
  const zone = await theatreTimeZone()
  const finish = await useSetting('core.under-18.latest-finish') as string | null
  for (const s of shifts) {
    const on = people.filter(p => p.shift_id === s.id).map(p => p.account_id)
    if (!on.length) continue
    const date = localDateOf(s.callAt, zone)
    const ages = await ageStatuses(on, date)
    const late = !!finish && s.endsAt > instantOfLocal(date, finish, zone)
    for (const id of on.filter(a => ages.get(a) === 'under-18')) out.set(`${s.id}:${id}`, late ? { underEighteen: true, lateFinish: finish! } : { underEighteen: true })
  }
  return out
}
