// Productions' groups for Availability (part 4, agreed with availability part 5): a production's
// current team, one department of it, or one position on it. Planned for by its leads and team managers.
import { sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import { can, nowMs, useDb, useSetting } from '#kit'
import { inAccountScope } from '#kit/accounts'
import { holdsTeamFact } from './team-facts'

export type GroupKind = 'team' | 'department' | 'position'
interface Parsed { kind: GroupKind, productionId: string, key: string | null }

export const PREFIX: Record<GroupKind, string> = { team: 'productions.team:', department: 'productions.department:', position: 'productions.position:' }
const PLANNED_BY = 'The production\'s leads'

export function parseGroup(id: string): Parsed | null {
  const kind = (Object.keys(PREFIX) as GroupKind[]).find(k => id.startsWith(PREFIX[k]))
  if (!kind) return null
  const [productionId, key] = id.slice(PREFIX[kind].length).split(':')
  if (!productionId || (kind === 'team') !== (key === undefined)) return null
  return { kind, productionId, key: key ?? null }
}

const NARROW: Record<GroupKind, (key: string | null) => SQL> = {
  team: () => sql``,
  department: key => sql` AND d.slug = ${key}`,
  position: key => sql` AND m.position_id = ${key}`,
}

// Core has no archived state: a production is current while not cancelled or withdrawn and, for the
// picker and a person's groups, within the team's standing period after its last performance.
const CURRENT = sql`FROM productions_team_members m JOIN productions_positions pos ON pos.id = m.position_id
    JOIN core_terms d ON d.id = pos.department_term_id JOIN core_productions p ON p.id = m.production_id
  WHERE m.left_on IS NULL AND p.state NOT IN ('cancelled', 'withdrawn')`

async function standing(): Promise<SQL> {
  const after = (await useSetting('core.programme.team-standing-after') as number) * 1000 // not-policy: seconds to milliseconds
  return sql` AND (p.last_ends_at IS NULL OR p.last_ends_at + ${after} > ${nowMs()})`
}

/** The current team's accounts, as a subquery (0006); a merged person is their survivor. */
export function membersOf(groupId: string): SQL {
  const g = parseGroup(groupId)
  if (!g) return sql`SELECT NULL AS id WHERE 0`
  return sql`SELECT DISTINCT coalesce((SELECT a.merged_into_id FROM core_accounts a WHERE a.id = m.account_id), m.account_id) AS id
    ${CURRENT} AND m.production_id = ${g.productionId}${NARROW[g.kind](g.key)}`
}

export async function canPlanFor(viewerId: string, productionId: string): Promise<boolean> {
  if (await holdsTeamFact('lead', viewerId, productionId)) return true
  return (await can({ kind: 'person', accountId: viewerId }, 'productions.team.manage', ['core.production', productionId])).allowed
}

interface Row { productionId: string, title: string, slug: string, departmentLabel: string, positionId: string, positionName: string }

async function rowsOf(where: SQL): Promise<Row[]> {
  return useDb().all<Row>(sql`SELECT DISTINCT m.production_id AS productionId, p.title, d.slug, d.label AS departmentLabel, pos.id AS positionId, pos.name AS positionName
    ${CURRENT}${where} ORDER BY p.title COLLATE NOCASE, p.id, d.sort, d.id, pos.sort, pos.name COLLATE NOCASE`)
}

/** Each production's groups of one kind, labelled by its title and the department or position. */
function groupsFrom(kind: GroupKind, rows: readonly Row[]): { id: string, label: string, productionId: string }[] {
  const out = new Map<string, { id: string, label: string, productionId: string }>()
  for (const r of rows) {
    const id = kind === 'team' ? `${PREFIX.team}${r.productionId}` : kind === 'department' ? `${PREFIX.department}${r.productionId}:${r.slug}` : `${PREFIX.position}${r.productionId}:${r.positionId}`
    const label = kind === 'team' ? r.title : `${r.title}: ${kind === 'department' ? r.departmentLabel : r.positionName}`
    out.set(id, { id, label, productionId: r.productionId })
  }
  return [...out.values()]
}

/** The groups of this kind on productions with a current team that the viewer plans for. */
export async function plannable(kind: GroupKind, viewerId: string): Promise<{ id: string, label: string }[]> {
  const groups = groupsFrom(kind, await rowsOf(await standing()))
  const allowed = new Map<string, boolean>()
  for (const id of new Set(groups.map(g => g.productionId))) allowed.set(id, await canPlanFor(viewerId, id))
  return groups.filter(g => allowed.get(g.productionId)).map(({ id, label }) => ({ id, label }))
}

/** The person's own groups of this kind, for Availability's sharing reasons and privacy page. */
export async function groupsOfPerson(kind: GroupKind, accountId: string): Promise<{ id: string, label: string, plannedBy: string }[]> {
  return groupsFrom(kind, await rowsOf(sql`${await standing()} AND ${inAccountScope('m.account_id', accountId)}`)).map(({ id, label }) => ({ id, label, plannedBy: PLANNED_BY }))
}
