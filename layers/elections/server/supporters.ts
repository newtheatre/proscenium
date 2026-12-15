// EL-13 (N4, N5): a nominee asks members by address to propose or second them; each confirms or
// declines alone, meeting the electorate when they confirm, and enough confirmed submits the nomination.
import { all, first, newId, nowMs, refuse, useSetting } from '#kit'
import type { Actor, UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { accountLabels, canonicalAccount, notify } from '#modules/core'
import { LIMITS } from '../shared/elections'
import type { SupporterKind, SupporterLine, SupportRequest } from '../shared/views'
import type { ContestRow } from './contests'
import { requireContest } from './contests'
import { requireElection } from './elections'
import { meetsElectorate } from './electorate'
import type { SupportInput } from './input'
import { accountByAddress } from './nominate'
import { requireNomination } from './nominations'
import type { NominationRow } from './nominations'
import { holdsRole } from './officials'

const ROLE_WORD: Record<SupporterKind, string> = { proposer: 'propose', seconder: 'second' }

interface SupporterRow { id: string, nominationId: string, accountId: string, kind: SupporterKind, state: 'requested' | 'confirmed' | 'declined' }

const needOf = (contest: ContestRow, kind: SupporterKind) => kind === 'proposer' ? contest.proposersNeeded : contest.secondersNeeded

async function requireOpen(nomination: NominationRow): Promise<void> {
  if (nomination.state !== 'awaiting-support') refuse('elections.support.not-awaiting', 'This nomination is not waiting for supporters.', { status: 409 })
  if ((await requireElection(nomination.electionId)).state !== 'nominations') refuse('elections.nomination.closed', 'Nominations are not open.', { status: 409 })
}

/** N4: the nominee asks someone, by a verified address, to propose or second them; they are told and answer on screen 5. */
export async function askSupport(unit: UnitView, nomination: NominationRow, input: SupportInput): Promise<{ id: string }> {
  await requireOpen(nomination)
  const contest = await requireContest(nomination.contestId)
  if (!needOf(contest, input.kind)) refuse('elections.support.not-needed', 'This contest needs none of these.', { status: 422, fields: { kind: 'Not needed for this contest.' } })
  const supporter = await accountByAddress(input.email)
  if (supporter === await canonicalAccount(nomination.accountId)) refuse('elections.support.self', 'You cannot support your own nomination.', { status: 422, fields: { email: 'This is your own address.' } })
  const id = newId('els')
  unit.add({
    sql: `INSERT INTO elections_supporters (id, nomination_id, account_id, kind, state, created_at, updated_at)
          SELECT ?1, ?2, ?3, ?4, 'requested', ?5, ?5 WHERE NOT EXISTS (SELECT 1 FROM elections_supporters WHERE nomination_id = ?2 AND state <> 'declined' AND account_id IN (${accountScopeSql('?3')}))
            AND (SELECT count(*) FROM elections_supporters WHERE nomination_id = ?2 AND state <> 'declined') < ?6`,
    params: [id, nomination.id, supporter, input.kind, nowMs(), LIMITS.supporters],
  }).expect(1, { code: 'elections.support.already', reason: 'They have already been asked, or this nomination has asked as many as it may.' })
  unit.audit({ action: 'update', record: ['elections.nomination', nomination.id], subject: supporter, detail: { asked: input.kind } })
  const election = await requireElection(nomination.electionId)
  await notify(unit, 'elections.support-request', {
    to: supporter,
    variables: { id: election.id, title: election.title, contest: contest.title, nominee: nomination.ballotName, role: ROLE_WORD[input.kind], request: id },
    subject: ['elections.election', election.id],
  })
  return { id }
}

/** The person's own request, in their account scope; anyone else's is not found. */
export async function requireOwnRequest(actor: Actor, id: string): Promise<SupporterRow> {
  const row = await first<SupporterRow>(`SELECT id, nomination_id AS nominationId, account_id AS accountId, kind, state FROM elections_supporters
    WHERE id = ?2 AND account_id IN (${accountScopeSql('?1')})`, actor.accountId ?? '', id)
  if (!row) refuse('core.not-found', 'There is no such request.', { status: 404 })
  return row!
}

/** Screen 5: who asked, for what, with the manifesto, and whether it can still be answered. */
export async function supportRequestView(row: SupporterRow): Promise<SupportRequest> {
  const nomination = await requireNomination(row.nominationId)
  const [contest, election] = await Promise.all([requireContest(nomination.contestId), requireElection(nomination.electionId)])
  return {
    id: row.id, kind: row.kind, state: row.state, ballotName: nomination.ballotName, manifesto: nomination.manifesto,
    contest: contest.title, election: election.title, electionId: election.id,
    open: row.state === 'requested' && nomination.state === 'awaiting-support' && election.state === 'nominations',
  }
}

async function checkSupporter(row: SupporterRow, nomination: NominationRow): Promise<void> {
  const election = await requireElection(nomination.electionId)
  const supporter = await canonicalAccount(row.accountId)
  const standing = await meetsElectorate(supporter, election)
  if (!standing.met) refuse('elections.not-entitled', standing.reason!, { status: 403 })
  if (supporter === await canonicalAccount(nomination.accountId)) refuse('elections.support.self', 'You cannot support your own nomination.', { status: 409 })
  if (await holdsRole(supporter, 'returning-officer', election.id)) refuse('elections.official-conflict', 'The returning officer cannot support a nomination in their own election.', { status: 409 })
  const most = await useSetting('elections.nominations.supports-per-person') as number
  if (!most) return
  const given = await first<{ n: number }>(`SELECT count(*) AS n FROM elections_supporters s JOIN elections_nominations n ON n.id = s.nomination_id
    WHERE n.contest_id = ?2 AND s.state = 'confirmed' AND s.account_id IN (${accountScopeSql('?1')})`, supporter, nomination.contestId)
  if ((given?.n ?? 0) >= most) refuse('elections.support.limit', `You already support as many nominations for this as one person may (${most}).`, { status: 409 })
}

/** N4, N5: the supporter confirms or declines; a confirmation that completes the supporters submits the nomination. */
export async function answerSupport(unit: UnitView, row: SupporterRow, accept: boolean): Promise<{ state: 'confirmed' | 'declined', nomination: string }> {
  if (row.state !== 'requested') refuse('elections.support.answered', 'You have already answered this request.', { status: 409 })
  const nomination = await requireNomination(row.nominationId)
  await requireOpen(nomination)
  if (accept) await checkSupporter(row, nomination)
  const at = nowMs()
  const state = accept ? 'confirmed' : 'declined'
  unit.add({ sql: 'UPDATE elections_supporters SET state = ?2, answered_at = ?3, updated_at = ?3 WHERE id = ?1 AND state = \'requested\'', params: [row.id, state, at] })
    .expect(1, { code: 'elections.support.answered', reason: 'You have already answered this request.' })
  const contest = await requireContest(nomination.contestId)
  const confirmed = await all<{ kind: SupporterKind, n: number }>('SELECT kind, count(*) AS n FROM elections_supporters WHERE nomination_id = ? AND state = \'confirmed\' GROUP BY kind', nomination.id)
  const has = (kind: SupporterKind) => (confirmed.find(c => c.kind === kind)?.n ?? 0) + (accept && row.kind === kind ? 1 : 0)
  const complete = accept && has('proposer') >= contest.proposersNeeded && has('seconder') >= contest.secondersNeeded
  if (complete) {
    unit.add({
      sql: `UPDATE elections_nominations SET state = 'submitted', submitted_at = ?2, updated_at = ?2 WHERE id = ?1 AND state = 'awaiting-support'
              AND (SELECT count(*) FROM elections_supporters WHERE nomination_id = ?1 AND kind = 'proposer' AND state = 'confirmed') >= ?3
              AND (SELECT count(*) FROM elections_supporters WHERE nomination_id = ?1 AND kind = 'seconder' AND state = 'confirmed') >= ?4`,
      params: [nomination.id, at, contest.proposersNeeded, contest.secondersNeeded],
    })
  }
  unit.audit({ action: 'update', record: ['elections.nomination', nomination.id], subject: row.accountId, detail: { support: state, kind: row.kind } })
  return { state, nomination: complete ? 'submitted' : nomination.state }
}

/** Supporter lines for nominations, by nomination id: who was asked, as what, and their answer. */
export async function supporterLines(whereSql: string, ...params: unknown[]): Promise<Map<string, SupporterLine[]>> {
  const rows = await all<SupporterRow>(`SELECT id, nomination_id AS nominationId, account_id AS accountId, kind, state FROM elections_supporters
    WHERE nomination_id IN (${whereSql}) ORDER BY created_at, id`, ...params)
  const names = await accountLabels(rows.map(r => r.accountId))
  const lines = new Map<string, SupporterLine[]>()
  for (const r of rows) lines.set(r.nominationId, [...lines.get(r.nominationId) ?? [], { id: r.id, kind: r.kind, state: r.state, name: names[r.accountId] ?? '' }])
  return lines
}

/** Screen 11: requests waiting for the person's answer, while each can still be answered. */
export async function openRequestsFor(accountId: string): Promise<SupportRequest[]> {
  const rows = await all<Omit<SupportRequest, 'open'>>(`SELECT s.id, s.kind, s.state, n.ballot_name AS ballotName, n.manifesto, c.title AS contest, e.title AS election, e.id AS electionId
    FROM elections_supporters s JOIN elections_nominations n ON n.id = s.nomination_id JOIN elections_contests c ON c.id = n.contest_id JOIN elections_elections e ON e.id = c.election_id
    WHERE s.account_id IN (${accountScopeSql('?1')}) AND s.state = 'requested' AND n.state = 'awaiting-support' AND e.state = 'nominations' ORDER BY s.created_at, s.id`, accountId)
  return rows.map(r => ({ ...r, open: true }))
}
