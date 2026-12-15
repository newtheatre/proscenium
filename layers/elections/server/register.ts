// EL-20 (rule R3): an official lets in someone the electorate misses, or strikes someone off, with a
// reason code, until voting closes and never once they have voted. The log keeps no account; the audit does.
import { first, newId, nowMs, refuse } from '#kit'
import type { Actor, UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { canonicalAccount } from '#modules/core'
import type { ElectionRow } from './elections'
import { meetsElectorate } from './electorate'
import type { RegisterInput } from './input'
import { logEntry } from './log'
import { actingRole } from './officials'

const OPEN = ['scheduled', 'nominations', 'candidates', 'voting']

interface RegisterRow { voted: number, removed: number, added: number }

async function rowOf(electionId: string, accountId: string): Promise<RegisterRow | null> {
  return first<RegisterRow>(`SELECT max(voted) AS voted, max(removed) AS removed, max(added_by IS NOT NULL AND removed = 0) AS added
    FROM elections_register WHERE election_id = ?2 AND account_id IN (${accountScopeSql('?1')}) HAVING count(*) > 0`, accountId, electionId)
}

async function check(election: ElectionRow, accountId: string, input: RegisterInput): Promise<void> {
  if (!OPEN.includes(election.state) || election.votingClosesAt <= nowMs()) refuse('elections.register.closed', 'The register can change only until voting closes.', { status: 409 })
  if (!await first('SELECT 1 AS x FROM core_accounts WHERE id = ?', accountId)) refuse('core.not-found', 'There is no such person.', { status: 404 })
  const row = await rowOf(election.id, accountId)
  if (row?.voted) refuse('elections.register.voted', 'They have already voted, so the register cannot change for them.', { status: 409 })
  await checkChange(election, accountId, input, row)
}

async function checkChange(election: ElectionRow, accountId: string, input: RegisterInput, row: RegisterRow | null): Promise<void> {
  if (input.change === 'strike' && row?.removed) refuse('elections.register.already-struck', 'They are already struck off for this election.', { status: 409 })
  if (input.change === 'add' && row?.added) refuse('elections.register.already-added', 'They have already been let in to this election.', { status: 409 })
  if (input.change === 'add' && !row?.removed && (await meetsElectorate(accountId, election)).met)
    refuse('elections.register.already-entitled', 'They are already entitled to vote in this election.', { status: 409 })
}

export async function changeRegister(unit: UnitView, actor: Actor, election: ElectionRow, input: RegisterInput): Promise<void> {
  const accountId = await canonicalAccount(input.accountId)
  await check(election, accountId, input)
  const strike = input.change === 'strike'
  unit.add({
    sql: `INSERT INTO elections_register (id, election_id, account_id, voted, added_by, removed) VALUES (?1, ?2, ?3, 0, ?4, ?5)
          ON CONFLICT (election_id, account_id) DO UPDATE SET added_by = excluded.added_by, removed = excluded.removed WHERE voted = 0`,
    params: [newId('elv', { random: true }), election.id, accountId, strike ? null : actor.accountId ?? null, strike ? 1 : 0],
  }).expect(1, { code: 'elections.register.voted', reason: 'They voted meanwhile, so the register cannot change for them.' })
  logEntry(unit, election.id, strike ? 'voter-struck-off' : 'voter-added', { role: await actingRole(actor, election.id) })
  unit.audit({ action: 'update', record: ['elections.election', election.id], subject: accountId, detail: { register: strike ? 'struck-off' : 'added', reason: input.reason } })
}

/** Screen 14c: how many officials have let in and struck off; never who, and never who has voted (R4). */
export async function registerChanges(electionId: string): Promise<{ added: number, struck: number }> {
  const row = await first<{ added: number, struck: number }>(`SELECT coalesce(sum(added_by IS NOT NULL AND removed = 0), 0) AS added, coalesce(sum(removed), 0) AS struck
    FROM elections_register WHERE election_id = ?`, electionId)
  return { added: row?.added ?? 0, struck: row?.struck ?? 0 }
}
