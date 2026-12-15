// What other modules may import as #modules/productions (part 4): the team, read through the account scope.
import { sql } from 'drizzle-orm'
import { today, useDb } from '#kit'
import { inAccountScope } from '#kit/accounts'
import type { TeamRow } from '../shared/productions'
import { teamOf } from './team'

export { DEPARTMENT_VOCABULARY } from '../shared/productions'
export type { TeamRow } from '../shared/productions'
export type { ScheduleItem, ScheduleSource } from './points/schedule-entry'

/** PD-04: the team in display order; left members too when asked. */
export function listTeam(productionId: string, options: { includeLeft?: boolean } = {}): Promise<TeamRow[]> {
  return teamOf(productionId, options)
}

export interface HeldPosition { productionId: string, teamMemberId: string, positionId: string, positionName: string, lead: boolean, departmentSlug: string }

/** PD-04: every position the person holds now, on any production. */
export async function teamPositionsOf(accountId: string): Promise<HeldPosition[]> {
  const on = await today()
  const rows = await useDb().all<Omit<HeldPosition, 'lead'> & { lead: number }>(sql`SELECT m.production_id AS productionId, m.id AS teamMemberId, m.position_id AS positionId,
      pos.name AS positionName, pos.lead, d.slug AS departmentSlug
    FROM productions_team_members m JOIN productions_positions pos ON pos.id = m.position_id JOIN core_terms d ON d.id = pos.department_term_id
    WHERE ${inAccountScope('m.account_id', accountId)} AND m.joined_on <= ${on} AND (m.left_on IS NULL OR m.left_on >= ${on})
    ORDER BY m.production_id, d.sort, pos.sort`)
  return rows.map(r => ({ ...r, lead: !!r.lead }))
}
