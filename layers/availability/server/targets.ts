// Turn into… (S10, AV-17): the targets an organiser may turn a found time into, and the hand-over to
// the owner, which makes its own draft. From a decided poll, the poll records what it became.
import { sql } from 'drizzle-orm'
import { nowMs, refuse, theatreTimeZone, usePoint, type Actor, type UnitView } from '#kit'
import { instantOfLocal } from '#kit/clock'
import { addDays, clockOf, DAY_MINUTES } from '../shared/grid'
import type { OpenTargetInput } from './inputs'
import { peopleOf } from './find'
import { decidedSlot, ONE_OUTCOME } from './polls'
import type { AvailabilityTarget, TargetSlot } from './points/target'

async function targets(): Promise<{ id: string, value: AvailabilityTarget }[]> {
  return (await usePoint<AvailabilityTarget>('availability.target')).map(c => ({ id: c.id, value: c.value }))
}

/** The targets this organiser may use for a find made from these groups. */
export async function offeredTargets(actor: Actor, groupIds: string[]): Promise<{ id: string, label: string }[]> {
  const out = []
  for (const t of await targets()) if (await t.value.offered(actor, { groupIds })) out.push({ id: t.id, label: t.value.label })
  return out
}

/** F9: whether a target claims these groups' meetings, such as a committee's, so none is arranged here. */
export async function meetingReplaced(groupIds: string[]): Promise<boolean> {
  return groupIds.length > 0 && (await targets()).some(t => t.value.replacesMeeting?.(groupIds) ?? false)
}

/** The slot from a decided poll, or from the organiser's own choices on Find a time. */
async function slotOf(actor: Actor, input: OpenTargetInput): Promise<TargetSlot> {
  if ('findId' in input) return decidedSlot(input.findId, actor)
  const zone = await theatreTimeZone()
  const { ids } = await peopleOf(actor, { groupIds: input.groupIds, accountIds: input.accountIds })
  const endDay = input.end >= DAY_MINUTES ? addDays(input.date, 1) : input.date
  return {
    from: instantOfLocal(input.date, clockOf(input.start), zone),
    to: instantOfLocal(endDay, clockOf(input.end % DAY_MINUTES), zone),
    accountIds: ids, groupIds: input.groupIds, title: input.title,
  }
}

/** S10: hands the slot to the target, which makes its draft; a poll keeps what it became. */
export async function openTarget(unit: UnitView, actor: Actor, targetId: string, input: OpenTargetInput): Promise<{ link: string }> {
  const target = (await targets()).find(t => t.id === targetId) ?? refuse('availability.target.unknown', 'There is no such thing to turn this into.', { status: 404 })
  const slot = await slotOf(actor, input)
  if (!await target.value.offered(actor, slot)) refuse('core.access.denied', 'You cannot make one of these for this group.', { status: 403 })
  const { ref, link } = await target.value.open(unit, actor, slot)
  if ('findId' in input) {
    unit.add(sql`UPDATE availability_finds SET target_id = ${targetId}, outcome_ref = ${`${ref[0]}:${ref[1]}`}, updated_at = ${nowMs()} WHERE id = ${input.findId} AND outcome_ref IS NULL`).expect(1, ONE_OUTCOME)
    unit.audit({ action: 'update', record: ['availability.find', input.findId], detail: { target: targetId } })
  }
  return { link }
}
