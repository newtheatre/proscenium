// EL-25 (rules D3, D4): within the window anyone who voted, or any candidate, challenges a result; the
// words go to the returning officer's inbox and the log keeps numbers. The answer dismisses, recounts or voids.
import { first, nowMs, refuse } from '#kit'
import type { Actor, UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { accountLabel, canonicalAccount, notify } from '#modules/core'
import { requireContest } from './contests'
import type { ContestRow } from './contests'
import { recountContest } from './count'
import { requireElection } from './elections'
import type { ElectionRow } from './elections'
import type { AnswerInput } from './input'
import { logEntry } from './log'
import { roleHolders } from './officials'
import { addResult, declaredFrom, inquorate } from './results'
import type { Declared } from './results'
import { tryApply } from './subjects'

const SECOND = 1000 // not-policy: milliseconds in a second

interface ResultRow { id: string, contestId: string, state: 'provisional' | 'final' | 'void', elected: string, unfilled: number, carried: number | null, quorate: number, turnout: number, challengesOpen: number, declaredAt: number }
interface Context { result: ResultRow, contest: ContestRow, election: ElectionRow }

async function contextOf(resultId: string): Promise<Context> {
  const result = await first<ResultRow>(`SELECT id, contest_id AS contestId, state, elected, unfilled, carried, quorate, turnout, challenges_open AS challengesOpen,
    declared_at AS declaredAt FROM elections_results WHERE id = ?`, resultId) ?? refuse('core.not-found', 'There is no such result.', { status: 404 })
  const contest = await requireContest(result.contestId)
  return { result, contest, election: await requireElection(contest.electionId) }
}

/** D3: someone who voted in the election, or a valid candidate in it. */
async function mayChallenge(accountId: string, electionId: string): Promise<boolean> {
  const row = await first(`SELECT 1 AS x WHERE EXISTS (SELECT 1 FROM elections_register WHERE election_id = ?1 AND voted = 1 AND account_id IN (${accountScopeSql('?2')}))
    OR EXISTS (SELECT 1 FROM elections_nominations n JOIN elections_contests c ON c.id = n.contest_id WHERE c.election_id = ?1 AND n.state = 'valid' AND n.account_id IN (${accountScopeSql('?2')}))`, electionId, accountId)
  return !!row
}

/** The end of a result's challenge window, while it is provisional. */
function challengeUntil(declaredAt: number | null, election: Pick<ElectionRow, 'challengeForSeconds'>): number | null {
  return declaredAt === null ? null : declaredAt + election.challengeForSeconds * SECOND
}

/** Whether this person may challenge some result of the election now. */
export async function mayChallengeNow(actor: Actor, election: ElectionRow, results: { challengeUntil: number | null }[]): Promise<boolean> {
  if (!actor.accountId || election.state !== 'declared') return false
  const open = results.some(r => (r.challengeUntil ?? 0) > nowMs())
  return open && mayChallenge(await canonicalAccount(actor.accountId), election.id)
}

export async function challenge(unit: UnitView, actor: Actor, resultId: string, text: string): Promise<void> {
  const { result, contest, election } = await contextOf(resultId)
  const until = challengeUntil(result.declaredAt, election)!
  if (result.state !== 'provisional' || until <= nowMs()) refuse('elections.challenge.closed', 'The time to challenge this result has passed.', { status: 409 })
  const accountId = await canonicalAccount(actor.accountId!)
  if (!await mayChallenge(accountId, election.id)) refuse('elections.challenge.not-entitled', 'Only someone who voted, or a candidate, can challenge a result.', { status: 403 })
  unit.add({
    sql: 'UPDATE elections_results SET challenges_open = challenges_open + 1, updated_at = ?2 WHERE id = ?1 AND state = \'provisional\' AND declared_at + ?3 > ?2',
    params: [result.id, nowMs(), election.challengeForSeconds * SECOND],
  }).expect(1, { code: 'elections.challenge.closed', reason: 'The time to challenge this result has passed.' })
  logEntry(unit, election.id, 'challenged', { figures: { open: result.challengesOpen + 1 } })
  unit.audit({ action: 'update', record: ['elections.result', result.id], detail: { challenged: true }, subject: accountId })
  const to = await roleHolders('returning-officer', election.id)
  const variables = { id: election.id, title: election.title, contest: contest.title, from: await accountLabel(accountId), text }
  if (to.length) await notify(unit, 'elections.challenged', { to, variables, subject: ['elections.result', result.id] })
}

function requireChallenged(result: ResultRow): void {
  if (result.state !== 'provisional' || !result.challengesOpen) refuse('elections.challenge.none-open', 'This result has no challenge to answer.', { status: 409 })
}

function clearChallenges(unit: UnitView, result: ResultRow): void {
  unit.add({ sql: 'UPDATE elections_results SET challenges_open = 0, updated_at = ?3 WHERE id = ?1 AND state = \'provisional\' AND challenges_open = ?2', params: [result.id, result.challengesOpen, nowMs()] })
    .expect(1, { code: 'elections.challenge.changed', reason: 'Another challenge came in meanwhile; look again.' })
}

function setAside(unit: UnitView, ctx: Context, reason: string): void {
  unit.add({
    sql: 'UPDATE elections_results SET state = \'void\', void_at = ?2, void_reason = ?3, challenges_open = 0, updated_at = ?2 WHERE id = ?1 AND state = \'provisional\' AND challenges_open = ?4',
    params: [ctx.result.id, nowMs(), reason, ctx.result.challengesOpen],
  }).expect(1, { code: 'elections.challenge.changed', reason: 'Another challenge came in meanwhile; look again.' })
  logEntry(unit, ctx.election.id, 'voided', { figures: { challenges: ctx.result.challengesOpen }, role: 'returning-officer' })
  unit.audit({ action: 'update', record: ['elections.result', ctx.result.id], detail: { state: 'void' } })
}

const same = (r: ResultRow, d: Declared) => JSON.stringify([...JSON.parse(r.elected) as string[]].sort()) === JSON.stringify([...d.elected].sort())
  && r.unfilled === d.unfilled && (r.carried === null ? null : !!r.carried) === d.carried

/** D4: a recount that agrees answers the challenges; one that differs sets the old result aside and declares the new one with a fresh window. */
async function recountAnswer(unit: UnitView, actor: Actor, ctx: Context, reason: string): Promise<Record<string, unknown>> {
  const live = ctx.result.state === 'provisional'
  if (live) requireChallenged(ctx.result)
  else if (ctx.result.state !== 'void' || await first('SELECT 1 AS x FROM elections_results WHERE contest_id = ? AND state <> \'void\'', ctx.contest.id))
    refuse('elections.challenge.none-open', 'This result has no challenge to answer.', { status: 409 })
  const counted = await recountContest(unit, actor, ctx.contest.id)
  if ('tieNeeded' in counted) return counted
  const found = declaredFrom(ctx.contest, counted.countId, counted.outcome)
  const fresh = ctx.result.quorate ? found : inquorate(ctx.contest, found)
  if (live && same(ctx.result, fresh)) {
    clearChallenges(unit, ctx.result)
    logEntry(unit, ctx.election.id, 'challenge-dismissed', { figures: { challenges: ctx.result.challengesOpen, recounted: 1 }, role: 'returning-officer' })
    unit.audit({ action: 'update', record: ['elections.result', ctx.result.id], detail: { recounted: true, changed: false } })
    return { changed: false }
  }
  if (live) setAside(unit, ctx, reason)
  await tryApply(ctx.contest, fresh)
  const at = nowMs()
  addResult(unit, ctx.contest, fresh, { quorate: !!ctx.result.quorate, turnout: ctx.result.turnout, at })
  logEntry(unit, ctx.election.id, 'declared', { figures: { contests: 1, quorate: ctx.result.quorate, turnout: ctx.result.turnout }, role: 'returning-officer' })
  unit.audit({ action: 'create', record: ['elections.contest', ctx.contest.id], detail: { redeclared: true } })
  return { changed: true }
}

/** D4: the returning officer's answer to a result's open challenges. */
export async function answerChallenge(unit: UnitView, actor: Actor, resultId: string, input: AnswerInput): Promise<Record<string, unknown>> {
  const ctx = await contextOf(resultId)
  if (ctx.election.state !== 'declared') refuse('elections.challenge.none-open', 'This result has no challenge to answer.', { status: 409 })
  if (input.answer === 'recount') return recountAnswer(unit, actor, ctx, input.reason!)
  requireChallenged(ctx.result)
  if (input.answer === 'void') setAside(unit, ctx, input.reason!)
  else {
    clearChallenges(unit, ctx.result)
    logEntry(unit, ctx.election.id, 'challenge-dismissed', { figures: { challenges: ctx.result.challengesOpen }, role: 'returning-officer' })
    unit.audit({ action: 'update', record: ['elections.result', ctx.result.id], detail: { challengesDismissed: ctx.result.challengesOpen } })
  }
  return { ok: true }
}
