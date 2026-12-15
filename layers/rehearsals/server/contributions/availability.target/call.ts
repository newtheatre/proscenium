// To availability.target (rule F3): a time found for a production's units or team becomes a draft call
// with them in it, offered to its schedule managers. The room is left to the planner, where its clashes show.
import { all, can, localDate, refuse, type Actor } from '#kit'
import type { AvailabilityTarget, TargetSlot } from '#modules/availability'
import { makeCall } from '../../calls'
import { kindsWithPurposes } from '../../kinds'
import { getSchedule } from '../../schedules'

const PREFIX = 'rehearsals.unit:'
const TEAM = /^productions\.(?:team|department|position):([^:]+)/
const unitIds = (groupIds: string[]) => groupIds.filter(g => g.startsWith(PREFIX)).map(g => g.slice(PREFIX.length))

/** The one production with an active schedule that every group (its units, or its team) belongs to, or null. */
async function productionOf(groupIds: string[]): Promise<{ id: string, slug: string } | null> {
  const teams = groupIds.filter(g => !g.startsWith(PREFIX)).map(g => TEAM.exec(g)?.[1])
  if (!groupIds.length || teams.some(t => !t)) return null
  const rows = await all<{ id: string, slug: string }>(`SELECT DISTINCT pr.id, pr.slug FROM core_productions pr JOIN rehearsals_schedules s ON s.production_id = pr.id AND s.state = 'active'
    WHERE pr.id IN (SELECT value FROM json_each(?)) OR pr.id IN (SELECT s2.production_id FROM rehearsals_units u JOIN rehearsals_schedules s2 ON s2.id = u.schedule_id
      WHERE u.state = 'active' AND u.id IN (SELECT value FROM json_each(?)))`, JSON.stringify(teams), JSON.stringify(unitIds(groupIds)))
  return rows.length === 1 ? rows[0]! : null
}

const manages = async (actor: Actor, productionId: string) => (await can(actor, 'rehearsals.schedule.manage', ['core.production', productionId])).allowed

export default {
  label: 'Rehearsal call',
  async offered(actor, slot) {
    const production = await productionOf(slot.groupIds)
    return !!production && manages(actor, production.id)
  },
  async open(unit, actor, slot: TargetSlot) {
    const production = (await productionOf(slot.groupIds))!
    const schedule = await getSchedule(production.id)
    const kind = (await kindsWithPurposes()).kinds.find(k => !k.retired) ?? refuse('rehearsals.rule', 'There is no call kind in use.', { status: 409, remedy: 'An admin adds a call kind first.' })
    const { callId } = await makeCall(unit, actor, {
      productionId: production.id, kindTermId: kind.id, title: slot.title, startsAt: slot.from, endsAt: slot.to,
      bookableId: null, place: schedule?.defaultPlace ?? 'To be arranged', notes: null, privateNotes: null,
      units: unitIds(slot.groupIds).map(unitId => ({ unitId, atLocal: null })),
      // A team group's people are named directly; a unit's come with the unit.
      people: slot.groupIds.every(g => g.startsWith(PREFIX)) ? [] : slot.accountIds.map(accountId => ({ accountId, fromAt: null, untilAt: null })),
    })
    const week = await localDate(slot.from)
    return { ref: ['rehearsals.call', callId] as const, link: `/members/productions/${encodeURIComponent(production.slug)}?tab=rehearsals.rehearsals&week=${week}&call=${encodeURIComponent(callId)}` }
  },
} satisfies AvailabilityTarget
