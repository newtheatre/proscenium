// To availability.group (rule F3): each unit of an active breakdown is a group, planned for by the
// production's schedule managers, so the planner reads its people's availability with their shared reasons.
import { sql } from 'drizzle-orm'
import { all, can, first, inAccountScope, useDb } from '#kit'
import type { AvailabilityGroup } from '#modules/availability'

const PREFIX = 'rehearsals.unit:'
const manages = async (viewerId: string, productionId: string) => (await can({ kind: 'person', accountId: viewerId }, 'rehearsals.schedule.manage', ['core.production', productionId])).allowed
const named = (u: { label: string, name: string | null }) => [u.label, u.name].filter(Boolean).join(' ')

interface UnitRow { id: string, label: string, name: string | null, production_id: string, production: string }
const UNITS = `SELECT u.id, u.label, u.name, s.production_id, pr.title AS production
  FROM rehearsals_units u JOIN rehearsals_schedules s ON s.id = u.schedule_id JOIN core_productions pr ON pr.id = s.production_id
  WHERE s.state = 'active' AND u.state = 'active'`

export default {
  prefix: PREFIX,
  async list(viewerId) {
    const units = await all<UnitRow>(`${UNITS} ORDER BY pr.title, u.sort, u.id`)
    const mine = new Set<string>()
    for (const productionId of new Set(units.map(u => u.production_id))) if (await manages(viewerId, productionId)) mine.add(productionId)
    return units.filter(u => mine.has(u.production_id)).map(u => ({ id: `${PREFIX}${u.id}`, label: named(u), hint: u.production }))
  },
  members: groupId => sql`SELECT account_id AS id FROM rehearsals_unit_people WHERE unit_id = ${groupId.slice(PREFIX.length)}`,
  async canPlan(viewerId, groupId) {
    const unit = await first<{ production_id: string }>(`${UNITS} AND u.id = ?`, groupId.slice(PREFIX.length))
    return !!unit && manages(viewerId, unit.production_id)
  },
  async groupsOf(accountId) {
    const units = await useDb().all<UnitRow>(sql.raw(`${UNITS} AND u.id IN (SELECT unit_id FROM rehearsals_unit_people p WHERE `).append(sql`${inAccountScope('p.account_id', accountId)}) ORDER BY pr.title, u.sort, u.id`))
    return units.map(u => ({ id: `${PREFIX}${u.id}`, label: `${u.production}: ${named(u)}`, plannedBy: 'The stage managers' }))
  },
} satisfies AvailabilityGroup
