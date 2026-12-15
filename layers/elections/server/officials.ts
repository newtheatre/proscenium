// Officials of one election (EL-03; rule E1). Appointment confers the facts, so authority to run an
// election ends when its officer is stood down and never carries into next year (0009).
import { z } from 'zod'
import { all, first, newId, nowMs, refuse } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import type { Actor, UnitView } from '#kit'
import { canonicalAccount } from '#modules/core'
import { OFFICIAL_ROLES } from '../shared/elections'
import type { OfficialRole } from '../shared/elections'
import type { ElectionRow } from './elections'
import { logEntry } from './log'

export const appointInput = z.object({ accountId: z.string().min(1), role: z.enum(OFFICIAL_ROLES) })

export interface OfficialRow { id: string, electionId: string, accountId: string, role: OfficialRole, endedAt: number | null }

const LIVE_ROLES: Record<'returning-officer' | 'official' | 'teller', readonly OfficialRole[]> = {
  'returning-officer': ['returning-officer', 'deputy'],
  'official': OFFICIAL_ROLES,
  'teller': ['returning-officer', 'deputy', 'teller'],
}
const roleList = (roles: readonly OfficialRole[]) => roles.map(r => `'${r}'`).join(', ')

/** Whether the account is a live official of the election (or of any, with no election) in these roles. */
export async function holdsRole(accountId: string, kind: keyof typeof LIVE_ROLES, electionId?: string): Promise<boolean> {
  const row = await first(`SELECT 1 AS x FROM elections_officials WHERE account_id IN (${accountScopeSql('?1')}) AND ended_at IS NULL AND role IN (${roleList(LIVE_ROLES[kind])}) AND (?2 IS NULL OR election_id = ?2) LIMIT 1`, accountId, electionId ?? null)
  return !!row
}

export async function roleHolders(kind: keyof typeof LIVE_ROLES, electionId?: string): Promise<string[]> {
  const rows = await all<{ id: string }>(`SELECT DISTINCT account_id AS id FROM elections_officials WHERE ended_at IS NULL AND role IN (${roleList(LIVE_ROLES[kind])}) AND (?1 IS NULL OR election_id = ?1)`, electionId ?? null)
  return Promise.all(rows.map(r => canonicalAccount(r.id)))
}

export async function officialsOf(electionId: string): Promise<OfficialRow[]> {
  return all<OfficialRow>('SELECT id, election_id AS electionId, account_id AS accountId, role, ended_at AS endedAt FROM elections_officials WHERE election_id = ? ORDER BY ended_at IS NOT NULL, role, created_at', electionId)
}

/** The role the actor acts in for the log: the highest live role they hold in this election. */
export async function actingRole(actor: Actor, electionId: string): Promise<OfficialRole | null> {
  if (!actor.accountId) return null
  const rows = await all<{ role: OfficialRole }>(`SELECT role FROM elections_officials WHERE account_id IN (${accountScopeSql('?1')}) AND election_id = ?2 AND ended_at IS NULL`, actor.accountId, electionId)
  return OFFICIAL_ROLES.find(r => rows.some(row => row.role === r)) ?? null
}

/** E1: the returning officer may not stand or support in the election. True when the account does. */
export async function takesPart(accountId: string, electionId: string): Promise<boolean> {
  const row = await first(`SELECT 1 AS x FROM elections_nominations n JOIN elections_contests c ON c.id = n.contest_id
      LEFT JOIN elections_supporters s ON s.nomination_id = n.id AND s.state <> 'declined' AND s.account_id IN (${accountScopeSql('?1')})
    WHERE c.election_id = ?2 AND n.state NOT IN ('withdrawn', 'rejected') AND (n.account_id IN (${accountScopeSql('?1')}) OR s.id IS NOT NULL) LIMIT 1`, accountId, electionId)
  return !!row
}

const CONFLICT = { code: 'elections.official-conflict', reason: 'A returning officer cannot stand or support in their own election.' }

export async function appointOfficial(unit: UnitView, actor: Actor, election: ElectionRow, input: z.infer<typeof appointInput>): Promise<string> {
  if (election.state === 'final' || election.state === 'cancelled') refuse('elections.election.finished', 'This election is over.', { status: 409 })
  const accountId = await canonicalAccount(input.accountId)
  if ((input.role === 'returning-officer' || input.role === 'deputy') && await takesPart(accountId, election.id))
    refuse(CONFLICT.code, CONFLICT.reason, { status: 409, fields: { accountId: 'Stands or supports in this election.' } })
  const already = await first(`SELECT 1 AS x FROM elections_officials WHERE election_id = ?1 AND role = ?2 AND ended_at IS NULL AND account_id IN (${accountScopeSql('?3')})`, election.id, input.role, accountId)
  if (already) refuse('elections.official.already', 'This person already has that role.', { status: 409, fields: { accountId: 'Already appointed.' } })
  const id = newId('elo')
  const one = input.role === 'returning-officer'
  unit.add({
    sql: `INSERT INTO elections_officials (id, election_id, account_id, role, appointed_by, created_at, updated_at)
          SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?6 WHERE NOT ?7 OR NOT EXISTS (SELECT 1 FROM elections_officials WHERE election_id = ?2 AND role = 'returning-officer' AND ended_at IS NULL)`,
    params: [id, election.id, accountId, input.role, actor.accountId, nowMs(), one ? 1 : 0],
  }).expect(1, { code: 'elections.official.one-returning', reason: 'This election already has a returning officer. Stand them down first.' })
  logEntry(unit, election.id, 'official-appointed', { figures: { role: input.role } })
  unit.audit({ action: 'create', record: ['elections.election', election.id], detail: { official: id, role: input.role } })
  return id
}

export async function standDown(unit: UnitView, election: ElectionRow, officialId: string): Promise<void> {
  const row = await first<OfficialRow>('SELECT id, role FROM elections_officials WHERE id = ? AND election_id = ?', officialId, election.id)
  if (!row) refuse('core.not-found', 'There is no such official.', { status: 404 })
  unit.add({ sql: 'UPDATE elections_officials SET ended_at = ?2, updated_at = ?2 WHERE id = ?1 AND ended_at IS NULL', params: [officialId, nowMs()] })
    .expect(1, { code: 'elections.official.ended', reason: 'This official has already stood down.' })
  logEntry(unit, election.id, 'official-stood-down', { figures: { role: row!.role } })
  unit.audit({ action: 'update', record: ['elections.election', election.id], detail: { official: officialId, ended: true } })
}
