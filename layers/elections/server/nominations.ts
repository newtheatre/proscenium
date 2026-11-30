// Standing for election and the returning officer's decision (EL-05, EL-06; part 3, N1 to N8). A
// nomination's words are seen by the electorate only from the close of nominations (N8).
import type { z } from 'zod'
import { all, first, newId, nowMs, refuse, requirements, useSetting } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import type { Actor, UnitView } from '#kit'
import { canonicalAccount } from '#modules/core'
import { LIMITS } from '../shared/elections'
import type { ContestRow } from './contests'
import { requireElection } from './elections'
import type { ElectionRow } from './elections'
import type { decideInput, StandInput } from './input'
import { logEntry } from './log'
import { noticeDecided } from './notices'
import { holdsRole } from './officials'

export const LIVE = '\'draft\', \'awaiting-acceptance\', \'awaiting-support\', \'submitted\', \'valid\'' // not-policy: the states of a live nomination

export interface NominationRow {
  id: string
  contestId: string
  electionId: string
  accountId: string
  ballotName: string
  manifesto: string | null
  state: 'draft' | 'awaiting-acceptance' | 'awaiting-support' | 'submitted' | 'valid' | 'rejected' | 'withdrawn'
  rejectionReason: string | null
  submittedAt: number | null
}

const COLUMNS = `n.id, n.contest_id AS contestId, c.election_id AS electionId, n.account_id AS accountId, n.ballot_name AS ballotName,
  n.manifesto, n.state, n.rejection_reason AS rejectionReason, n.submitted_at AS submittedAt`
const FROM = 'FROM elections_nominations n JOIN elections_contests c ON c.id = n.contest_id'

export async function requireNomination(id: string): Promise<NominationRow> {
  const row = await first<NominationRow>(`SELECT ${COLUMNS} ${FROM} WHERE n.id = ?`, id)
  if (!row) refuse('core.not-found', 'There is no such nomination.', { status: 404 })
  return row!
}

/** Every nomination in the election, by contest, for the officials (screen 14b). */
export async function nominationsOf(electionId: string): Promise<NominationRow[]> {
  return all<NominationRow>(`SELECT ${COLUMNS} ${FROM} WHERE c.election_id = ? ORDER BY c.sort_order, c.id, n.created_at, n.id`, electionId)
}

/** The account's own nominations in any election, newest first (screen 11). */
export async function nominationsFor(accountId: string): Promise<(NominationRow & { contest: string, election: string, proposersNeeded: number, secondersNeeded: number })[]> {
  return all(`SELECT ${COLUMNS}, c.title AS contest, e.title AS election, c.proposers_needed AS proposersNeeded, c.seconders_needed AS secondersNeeded ${FROM} JOIN elections_elections e ON e.id = c.election_id
    WHERE n.account_id IN (${accountScopeSql('?1')}) ORDER BY n.created_at DESC, n.id DESC`, accountId)
}

/** Screen 11's count: the account's nominations in any election, in its account scope. */
export async function countNominationsFor(accountId: string): Promise<number> {
  return (await first<{ n: number }>(`SELECT count(*) AS n FROM elections_nominations WHERE account_id IN (${accountScopeSql('?1')})`, accountId))?.n ?? 0
}

/** N8: the valid candidates of each contest, once nominations have closed; nothing before. */
export async function candidatesOf(election: ElectionRow): Promise<Pick<NominationRow, 'id' | 'contestId' | 'ballotName' | 'manifesto'>[]> {
  if (['draft', 'scheduled', 'nominations', 'cancelled'].includes(election.state)) return []
  return all(`SELECT n.id, n.contest_id AS contestId, n.ballot_name AS ballotName, n.manifesto ${FROM}
    WHERE c.election_id = ? AND c.withdrawn_at IS NULL AND n.state = 'valid' ORDER BY c.sort_order, c.id, n.ballot_name, n.id`, election.id)
}

/** N1: whether the account meets every one of the contest's requirements to stand; the first reason if not. */
export async function mayStand(accountId: string, contest: ContestRow): Promise<{ met: boolean, reason?: string }> {
  if (!contest.candidateRefs.length) return { met: true }
  const answers = await requirements.check({ accounts: [accountId], refs: contest.candidateRefs, record: ['elections.contest', contest.id], whenUnavailable: 'not-met' })
  const unmet = answers.find(a => a.verdict !== 'met')
  return unmet ? { met: false, reason: unmet.reason ?? 'You do not meet who may stand for this.' } : { met: true }
}

async function checkManifesto(manifesto: string | null | undefined): Promise<string | null> {
  if (!manifesto) return null
  const longest = await useSetting('elections.nominations.manifesto-length') as number
  if (!longest) refuse('elections.nomination.no-manifestos', 'This theatre does not take manifestos.', { status: 422, fields: { manifesto: 'Leave this empty.' } })
  if (manifesto.length > longest) refuse('elections.nomination.manifesto-long', `A manifesto can be at most ${longest} characters.`, { status: 422, fields: { manifesto: `At most ${longest} characters.` } })
  return manifesto
}

/** N2: no other live nomination of the account in this contest, nor in the election when one-contest is on. */
export function noOtherSql(oneContest: boolean): string {
  return `NOT EXISTS (SELECT 1 FROM elections_nominations o JOIN elections_contests oc ON oc.id = o.contest_id
    WHERE o.state IN (${LIVE}) AND o.account_id IN (${accountScopeSql('?3')}) AND ${oneContest ? 'oc.election_id = ?2' : 'o.contest_id = ?1'})`
}

/** EL-05: the actor stands in a seat contest while nominations are open. */
export async function stand(unit: UnitView, actor: Actor, contest: ContestRow, input: StandInput): Promise<{ id: string, state: string }> {
  const election = await requireElection(contest.electionId)
  if (election.state !== 'nominations') refuse('elections.nomination.closed', 'Nominations are not open.', { status: 409 })
  if (contest.kind !== 'seats' || contest.withdrawnAt !== null) refuse('elections.nomination.not-seats', 'Nobody stands for this contest.', { status: 409 })
  const accountId = await canonicalAccount(actor.accountId!)
  if (await holdsRole(accountId, 'returning-officer', election.id)) refuse('elections.official-conflict', 'The returning officer cannot stand in their own election.', { status: 409 })
  const can = await mayStand(accountId, contest)
  if (!can.met) refuse('elections.nomination.not-eligible', can.reason!, { status: 403 })
  const manifesto = await checkManifesto(input.manifesto)
  const oneContest = await useSetting('elections.nominations.one-contest') as boolean
  const supported = contest.proposersNeeded + contest.secondersNeeded > 0
  const id = newId('elm')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO elections_nominations (id, contest_id, account_id, ballot_name, manifesto, state, submitted_at, created_at, updated_at)
          SELECT ?4, ?1, ?3, ?5, ?6, ?7, ?8, ?9, ?9 WHERE ${noOtherSql(oneContest)}
            AND EXISTS (SELECT 1 FROM elections_elections WHERE id = ?2 AND state = 'nominations')`,
    params: [contest.id, election.id, accountId, id, input.ballotName, manifesto, supported ? 'awaiting-support' : 'submitted', supported ? null : at, at],
  }).expect(1, { code: 'elections.nomination.already', reason: oneContest ? 'You already stand in this election.' : 'You already stand for this.' })
  unit.audit({ action: 'create', record: ['elections.nomination', id] })
  return { id, state: supported ? 'awaiting-support' : 'submitted' }
}

/** The nominee changes their ballot name or manifesto while nominations are open and it is undecided. */
export async function amend(unit: UnitView, nomination: NominationRow, input: StandInput): Promise<void> {
  const manifesto = await checkManifesto(input.manifesto)
  unit.add({
    sql: `UPDATE elections_nominations SET ballot_name = ?2, manifesto = ?3, updated_at = ?4
          WHERE id = ?1 AND state IN ('draft', 'awaiting-acceptance', 'awaiting-support', 'submitted')
            AND contest_id IN (SELECT c.id FROM elections_contests c JOIN elections_elections e ON e.id = c.election_id WHERE e.state = 'nominations')`,
    params: [nomination.id, input.ballotName, manifesto, nowMs()],
  }).expect(1, { code: 'elections.nomination.fixed', reason: 'This nomination can no longer change.' })
  unit.audit({ action: 'update', record: ['elections.nomination', nomination.id] })
}

/**
 * EL-06, N5: a submitted nomination is decided while nominations are open or before voting; a
 * decision can be reversed until nominations close. The reason goes to the nominee only.
 */
export async function decide(unit: UnitView, actor: Actor, nomination: NominationRow, input: z.infer<typeof decideInput>): Promise<void> {
  const election = await requireElection(nomination.electionId)
  const open = election.state === 'nominations'
  if (!open && election.state !== 'candidates') refuse('elections.nomination.too-late', 'Nominations can no longer be decided.', { status: 409 })
  const from = open ? ['submitted', 'valid', 'rejected'] : ['submitted']
  if (!from.includes(nomination.state)) refuse('elections.nomination.not-submitted', open ? 'Only a submitted nomination can be decided.' : 'Nominations have closed, so this decision stands.', { status: 409 })
  unit.add({
    sql: `UPDATE elections_nominations SET state = ?2, rejection_reason = ?3, decided_by = ?4, updated_at = ?5
          WHERE id = ?1 AND state IN (${from.map(s => `'${s}'`).join(', ')})
            AND contest_id IN (SELECT c.id FROM elections_contests c JOIN elections_elections e ON e.id = c.election_id WHERE e.state = ?6)`,
    params: [nomination.id, input.decision, input.decision === 'rejected' ? input.reason : null, actor.accountId ?? null, nowMs(), election.state],
  }).expect(1, { code: 'elections.nomination.not-submitted', reason: 'This nomination changed meanwhile.' })
  logEntry(unit, election.id, 'nomination-decided', { figures: { [input.decision]: 1 }, role: 'returning-officer' })
  unit.audit({ action: 'update', record: ['elections.nomination', nomination.id], detail: { state: input.decision } })
  await noticeDecided(unit, election, nomination, input.decision === 'rejected' ? input.reason ?? '' : null)
}

/** N1 at close: a submitted or valid nominee who no longer meets who may stand is rejected with the source's reason. */
export async function recheckAtClose(unit: UnitView, electionId: string, contests: ContestRow[]): Promise<number> {
  let rejected = 0
  for (const contest of contests.filter(c => c.kind === 'seats' && c.candidateRefs.length)) {
    const rows = await all<{ id: string, accountId: string }>('SELECT id, account_id AS accountId FROM elections_nominations WHERE contest_id = ? AND state IN (\'submitted\', \'valid\')', contest.id)
    for (const row of rows) {
      const can = await mayStand(row.accountId, contest)
      if (can.met) continue
      rejected++
      unit.add({
        sql: 'UPDATE elections_nominations SET state = \'rejected\', rejection_reason = ?2, decided_by = NULL, updated_at = ?3 WHERE id = ?1 AND state IN (\'submitted\', \'valid\')',
        params: [row.id, can.reason!.slice(0, LIMITS.reason), nowMs()],
      })
    }
  }
  if (rejected) logEntry(unit, electionId, 'nomination-decided', { figures: { rejectedAtClose: rejected }, role: 'system' })
  return rejected
}

/** The nominee's own nomination, in their account scope; anyone else's is not found. */
export async function requireOwnNomination(actor: Actor, id: string): Promise<NominationRow> {
  const row = await first<NominationRow>(`SELECT ${COLUMNS} ${FROM} WHERE n.id = ?2 AND n.account_id IN (${accountScopeSql('?1')})`, actor.accountId ?? '', id)
  if (!row) refuse('core.not-found', 'There is no such nomination.', { status: 404 })
  return row!
}
