// The three team facts (part 3): a current team row (joined, not yet left) on a production that is still
// current for its team, by core's own standing period; a production with no performances counts.
import { sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import { first, nowMs, today, useDb, useSetting } from '#kit'
import { inAccountScope } from '#kit/accounts'
import { canonicalAccount } from '#modules/core'

export type TeamFact = 'member' | 'lead' | 'stage-management'

const NARROW: Record<TeamFact, SQL> = {
  'member': sql``,
  'lead': sql` AND pos.lead = 1`,
  'stage-management': sql` AND d.slug = 'stage-management'`,
}

/** The FROM and WHERE of current team rows (aliases m, pos, d and p), for callers that select from them. */
export async function currentRows(kind: TeamFact, productionId?: string): Promise<SQL> {
  const standing = (await useSetting('core.programme.team-standing-after') as number) * 1000 // not-policy: seconds to milliseconds
  const on = await today()
  return sql`FROM productions_team_members m
      JOIN productions_positions pos ON pos.id = m.position_id
      JOIN core_terms d ON d.id = pos.department_term_id
      JOIN core_productions p ON p.id = m.production_id
    WHERE m.joined_on <= ${on} AND (m.left_on IS NULL OR m.left_on >= ${on})
      AND p.state <> 'cancelled' AND (p.last_ends_at IS NULL OR p.last_ends_at + ${standing} > ${nowMs()})
      ${productionId ? sql`AND m.production_id = ${productionId}` : sql``}${NARROW[kind]}`
}

export async function holdsTeamFact(kind: TeamFact, accountId: string, productionId?: string): Promise<boolean> {
  const rows = await currentRows(kind, productionId)
  return !!await useDb().get(sql`SELECT 1 ${rows} AND ${inAccountScope('m.account_id', accountId)} LIMIT 1`)
}

/** Everyone holding the fact now, on one production or on any: the survivors' ids. */
export async function teamFactHolders(kind: TeamFact, productionId?: string): Promise<string[]> {
  const rows = await useDb().all<{ id: string }>(sql`SELECT DISTINCT m.account_id AS id ${await currentRows(kind, productionId)}`)
  return [...new Set(await Promise.all(rows.map(r => canonicalAccount(r.id))))].sort()
}

export interface MyTeamRow { productionId: string, slug: string, title: string, firstStartsAt: number | null, lastEndsAt: number | null, positionName: string, characterName: string | null }

/** S13: the person's current team rows, on productions still current for their team. */
export async function myTeamRows(accountId: string): Promise<MyTeamRow[]> {
  // PD-51: dates from every performance scheduled or played, so a finished run keeps its dates.
  return useDb().all<MyTeamRow>(sql`SELECT m.production_id AS productionId, p.slug, p.title,
      (SELECT min(f.starts_at) FROM core_performances f WHERE f.production_id = p.id AND f.state IN ('scheduled', 'completed')) AS firstStartsAt,
      (SELECT max(f.ends_at) FROM core_performances f WHERE f.production_id = p.id AND f.state IN ('scheduled', 'completed')) AS lastEndsAt,
      pos.name AS positionName, m.character_name AS characterName
    ${await currentRows('member')} AND ${inAccountScope('m.account_id', accountId)}
    ORDER BY d.sort, pos.sort`)
}

/** The production a fact is asked about: itself, or a performance's, so a fact on a production reaches its performances. Null for any other record. */
export async function productionOfRecord(record?: { type: string, id: string }): Promise<string | null | undefined> {
  if (!record) return undefined
  if (record.type === 'core.production') return record.id
  if (record.type !== 'core.performance') return null
  return (await first<{ productionId: string }>('SELECT production_id AS productionId FROM core_performances WHERE id = ?', record.id))?.productionId ?? null
}
