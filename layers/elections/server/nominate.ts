// EL-12 and EL-14 (N3, N7): a member nominates someone else, chosen by name from the electorate, who
// alone accepts or declines; a nominee withdraws until voting closes, and after voting opens the count excludes them.
import { first, newId, nowMs, refuse, useSetting } from '#kit'
import type { Actor, UnitView } from '#kit'
import { accountLabel, canonicalAccount, notify, searchAccounts } from '#modules/core'
import type { ContestRow } from './contests'
import { requireElection } from './elections'
import type { ElectionRow } from './elections'
import { meetsElectorate } from './electorate'
import { entitledAmong } from './entitled'
import type { NominateInput } from './input'
import { LIVE, mayStand, noOtherSql } from './nominations'
import type { NominationRow } from './nominations'
import { holdsRole } from './officials'

export async function accountByAddress(address: string): Promise<string> {
  const row = await first<{ accountId: string }>('SELECT account_id AS accountId FROM core_account_emails WHERE address = ? AND verified_at IS NOT NULL', address)
  if (!row) refuse('elections.nomination.no-such-person', 'Nobody has an account with this address.', { status: 422, fields: { email: 'Check the address, or ask them to sign in once first.' } })
  return canonicalAccount(row!.accountId)
}

async function electorateMember(accountId: string, election: ElectionRow): Promise<string> {
  const id = await canonicalAccount(accountId)
  if (!(await entitledAmong(election, [id])).has(id))
    refuse('elections.nomination.not-in-electorate', 'Choose someone who may vote in this election.', { status: 422, fields: { accountId: 'Choose a name from the list.' } })
  return id
}

async function nominatorOrRefuse(actor: Actor, election: ElectionRow): Promise<string> {
  if (election.state !== 'nominations') refuse('elections.nomination.closed', 'Nominations are not open.', { status: 409 })
  const nominator = await canonicalAccount(actor.accountId!)
  const standing = await meetsElectorate(nominator, election)
  if (!standing.met) refuse('elections.not-entitled', standing.reason!, { status: 403 })
  return nominator
}

/** N3: the picker's answer, names only: others the electorate includes now, for a member while nominations are open. */
export async function nomineesFor(actor: Actor, election: ElectionRow, text: string): Promise<{ id: string, label: string, name: string | null }[]> {
  const nominator = await nominatorOrRefuse(actor, election)
  const found = (await searchAccounts(text)).filter(p => p.id !== nominator && !p.disabled)
  const entitled = await entitledAmong(election, found.map(p => p.id))
  return found.filter(p => entitled.has(p.id)).map(p => ({ id: p.id, label: p.label, name: p.name }))
}

/** N3: a member of the electorate nominates someone else, whose nomination waits for them to accept. */
export async function nominate(unit: UnitView, actor: Actor, contest: ContestRow, input: NominateInput): Promise<{ id: string, state: 'awaiting-acceptance' }> {
  const election = await requireElection(contest.electionId)
  if (contest.kind !== 'seats' || contest.withdrawnAt !== null) refuse('elections.nomination.not-seats', 'Nobody stands for this contest.', { status: 409 })
  const nominator = await nominatorOrRefuse(actor, election)
  const nominee = input.accountId ? await electorateMember(input.accountId, election) : await accountByAddress(input.email!)
  if (nominee === nominator) refuse('elections.nomination.self', 'To stand yourself, use Stand for election.', { status: 422, fields: input.accountId ? { accountId: 'This is you.' } : { email: 'This is your own address.' } })
  if (await holdsRole(nominee, 'returning-officer', election.id)) refuse('elections.official-conflict', 'The returning officer cannot stand in their own election.', { status: 409 })
  const oneContest = await useSetting('elections.nominations.one-contest') as boolean
  const id = newId('elm')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO elections_nominations (id, contest_id, account_id, ballot_name, nominated_by, state, created_at, updated_at)
          SELECT ?4, ?1, ?3, ?5, ?6, 'awaiting-acceptance', ?7, ?7 WHERE ${noOtherSql(oneContest)}
            AND EXISTS (SELECT 1 FROM elections_elections WHERE id = ?2 AND state = 'nominations')`,
    params: [contest.id, election.id, nominee, id, input.ballotName, nominator, at],
  }).expect(1, { code: 'elections.nomination.already-nominated', reason: 'They already stand, or have been nominated, for this.' })
  unit.audit({ action: 'create', record: ['elections.nomination', id], subject: nominee })
  await notify(unit, 'elections.nomination-request', {
    to: nominee,
    variables: { id: election.id, title: election.title, contest: contest.title, nominator: await accountLabel(nominator) },
    subject: ['elections.election', election.id],
  })
  return { id, state: 'awaiting-acceptance' }
}

/** N3, N1: only the nominee accepts, meeting who may stand, or declines, which ends it, while nominations are open. */
export async function answerNomination(unit: UnitView, nomination: NominationRow, contest: ContestRow, accept: boolean): Promise<{ state: string }> {
  if (nomination.state !== 'awaiting-acceptance') refuse('elections.nomination.not-awaiting', 'This nomination is not waiting for an answer.', { status: 409 })
  const election = await requireElection(nomination.electionId)
  if (election.state !== 'nominations') refuse('elections.nomination.closed', 'Nominations are not open.', { status: 409 })
  const supported = contest.proposersNeeded + contest.secondersNeeded > 0
  if (accept) {
    const can = await mayStand(nomination.accountId, contest)
    if (!can.met) refuse('elections.nomination.not-eligible', can.reason!, { status: 403 })
  }
  const state = !accept ? 'withdrawn' : supported ? 'awaiting-support' : 'submitted'
  const at = nowMs()
  unit.add({
    sql: 'UPDATE elections_nominations SET state = ?2, submitted_at = ?3, withdrawn_at = ?4, updated_at = ?5 WHERE id = ?1 AND state = \'awaiting-acceptance\'',
    params: [nomination.id, state, state === 'submitted' ? at : null, accept ? null : at, at],
  }).expect(1, { code: 'elections.nomination.not-awaiting', reason: 'This nomination changed meanwhile.' })
  unit.audit({ action: 'update', record: ['elections.nomination', nomination.id], detail: { state } })
  return { state }
}

const WITHDRAW_FROM = ['nominations', 'candidates', 'voting']

/** N7: the nominee withdraws a live nomination until voting closes; after voting opens the count excludes them. */
export async function withdrawNomination(unit: UnitView, nomination: NominationRow): Promise<{ state: 'withdrawn' }> {
  if (!['draft', 'awaiting-acceptance', 'awaiting-support', 'submitted', 'valid'].includes(nomination.state))
    refuse('elections.nomination.not-live', 'This nomination has already ended.', { status: 409 })
  const election = await requireElection(nomination.electionId)
  if (!WITHDRAW_FROM.includes(election.state) || election.votingClosesAt <= nowMs()) refuse('elections.nomination.too-late', 'Voting has closed, so you can no longer withdraw.', { status: 409 })
  const at = nowMs()
  unit.add({
    sql: `UPDATE elections_nominations SET state = 'withdrawn', withdrawn_at = ?2, updated_at = ?2 WHERE id = ?1 AND state IN (${LIVE})`,
    params: [nomination.id, at],
  }).expect(1, { code: 'elections.nomination.not-live', reason: 'This nomination changed meanwhile.' })
  unit.audit({ action: 'update', record: ['elections.nomination', nomination.id], detail: { state: 'withdrawn', afterVotingOpened: at >= election.votingOpensAt ? 1 : 0 } })
  return { state: 'withdrawn' }
}
