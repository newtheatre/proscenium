// Publishing the notice and the clock (EL-04; part 3, the election). Once the notice is out the task
// elections.advance-elections moves each election when its time comes; nobody opens or closes it by hand.
import { all, factHolders, first, nowMs, refuse, requirements, useSetting } from '#kit'
import type { Actor, UnitView } from '#kit'
import type { ElectionState } from '../shared/elections'
import { contestsOf } from './contests'
import { checkTimes, ELECTION_COLUMNS, electionRow } from './elections'
import type { ElectionRow } from './elections'
import { entitledAccounts } from './entitled'
import { logEntry } from './log'
import { queueNotice } from './notice-kinds'
import { queueReminder } from './notices'
import { recheckAtClose } from './nominations'
import { makeFinal, windowPassed } from './results'
import { roleHolders, takesPart } from './officials'

const SECOND = 1000 // not-policy: milliseconds in a second
const FACT = 'fact:'
const PAGE = 100 // not-policy: a bound on one run; the next run carries on

/** E4 with E1: every reference resolves, and each is a fact whose holders can be counted, so the electorate is exact. */
async function checkElectorate(refs: string[]): Promise<void> {
  const described = await requirements.describe(refs)
  const missing = refs.filter(r => !described[r])
  if (missing.length) refuse('elections.election.electorate-unknown', `Who may vote names something the site cannot check: ${missing.join(', ')}.`, { status: 422, fields: { electorateRefs: 'Remove or replace it.' } })
  const uncountable: string[] = []
  for (const ref of refs) {
    if (!ref.startsWith(FACT) || await factHolders(ref.slice(FACT.length)) === null) uncountable.push(ref)
  }
  if (uncountable.length) refuse('elections.election.electorate-uncountable', `Who may vote can name only facts whose holders can be counted, such as fact:membership.voter, so the electorate and turnout are exact. Not countable: ${uncountable.join(', ')}.`, { status: 422, fields: { electorateRefs: 'Keep only countable facts.' } })
}

/** E1 to E4, then the election is scheduled and the clock takes over. */
export async function publishNotice(unit: UnitView, actor: Actor, election: ElectionRow): Promise<void> {
  if (election.state !== 'draft') refuse('elections.election.published', 'The notice is already published.', { status: 409 })
  const returning = await roleHolders('returning-officer', election.id)
  if (!returning.length) refuse('elections.election.no-returning-officer', 'Appoint a returning officer first.', { status: 422 })
  for (const id of returning) {
    if (await takesPart(id, election.id)) refuse('elections.official-conflict', 'A returning officer cannot stand or support in their own election.', { status: 409 })
  }
  const contests = await contestsOf(election.id)
  if (!contests.length) refuse('elections.election.no-contests', 'Add at least one contest.', { status: 422 })
  if (contests.some(c => c.kind === 'seats') && election.nominationsOpenAt === null)
    refuse('elections.election.nominations-needed', 'An election with seats to fill needs nomination times.', { status: 422, fields: { nominationsOpenAt: 'Needed for seat contests.' } })
  await checkTimes(election)
  const least = await useSetting('elections.notice.least') as number
  const firstStage = election.nominationsOpenAt ?? election.votingOpensAt
  if (firstStage - nowMs() < least * SECOND)
    refuse('elections.election.notice-short', 'The notice must go out further ahead of the first stage than that.', { status: 422, fields: { [election.nominationsOpenAt === null ? 'votingOpensAt' : 'nominationsOpenAt']: 'Too soon after the notice.' } })
  await checkElectorate(election.electorateRefs)
  const challenge = await useSetting('elections.results.challenge-for') as number
  unit.add({
    sql: 'UPDATE elections_elections SET state = \'scheduled\', notice_at = ?2, challenge_for_seconds = ?3, updated_at = ?2 WHERE id = ?1 AND state = \'draft\'',
    params: [election.id, nowMs(), challenge],
  }).expect(1, { code: 'elections.election.published', reason: 'The notice is already published.' })
  logEntry(unit, election.id, 'notice-published', { figures: { contests: contests.length }, role: 'returning-officer' })
  unit.announce('elections.election.scheduled', { electionId: election.id }, { record: ['elections.election', election.id] })
  queueNotice(unit, election.id, 'notice')
  unit.audit({ action: 'update', record: ['elections.election', election.id], detail: { state: 'scheduled', by: actor.accountId ? 'person' : 'system' } })
}

interface Step { from: ElectionState, to: ElectionState, due: (e: ElectionRow) => boolean }

/** The clock's moves in order; an election with no nominations goes straight to candidates. */
const STEPS: Step[] = [
  { from: 'scheduled', to: 'nominations', due: e => e.nominationsOpenAt !== null && e.nominationsOpenAt <= nowMs() },
  { from: 'scheduled', to: 'candidates', due: e => e.nominationsOpenAt === null },
  { from: 'nominations', to: 'candidates', due: e => e.nominationsCloseAt !== null && e.nominationsCloseAt <= nowMs() },
  { from: 'candidates', to: 'voting', due: e => e.votingOpensAt <= nowMs() },
  { from: 'voting', to: 'closed', due: e => e.votingClosesAt <= nowMs() },
]

/** The next move due for an election now, if any. */
export function nextStep(election: ElectionRow): Step | null {
  return STEPS.find(s => s.from === election.state && s.due(election)) ?? null
}

/** Elections the clock may move: a time passed or no nominations, or declared with the challenge window over. */
export async function dueElections(): Promise<ElectionRow[]> {
  const rows = await all<Parameters<typeof electionRow>[0]>(
    `SELECT ${ELECTION_COLUMNS} FROM elections_elections e
      WHERE e.state IN ('scheduled', 'nominations', 'candidates', 'voting', 'declared')
        AND (e.nominations_open_at IS NULL OR e.nominations_open_at <= ?1 OR e.state <> 'scheduled')
        AND (e.state <> 'declared' OR NOT EXISTS (SELECT 1 FROM elections_results r JOIN elections_contests c ON c.id = r.contest_id
          WHERE c.election_id = e.id AND r.state = 'provisional' AND (r.challenges_open > 0 OR r.declared_at + e.challenge_for_seconds * ?3 > ?1)))
        AND (e.state <> 'nominations' OR e.nominations_close_at <= ?1)
        AND (e.state <> 'candidates' OR e.voting_opens_at <= ?1)
        AND (e.state <> 'voting' OR e.voting_closes_at <= ?1)
      ORDER BY e.voting_opens_at LIMIT ?2`, nowMs(), PAGE, SECOND)
  return rows.map(electionRow)
}

/** N6: at close, anything not yet submitted lapses to withdrawn. */
function lapseUnsubmitted(unit: UnitView, electionId: string): void {
  unit.add({
    sql: `UPDATE elections_nominations SET state = 'withdrawn', withdrawn_at = ?2, updated_at = ?2
          WHERE state IN ('draft', 'awaiting-acceptance', 'awaiting-support') AND contest_id IN (SELECT id FROM elections_contests WHERE election_id = ?1)`,
    params: [electionId, nowMs()],
  })
}

/** N6: voting cannot open while a submitted nomination is undecided. */
async function undecided(electionId: string): Promise<number> {
  const row = await first<{ n: number }>(`SELECT count(*) AS n FROM elections_nominations n JOIN elections_contests c ON c.id = n.contest_id
    WHERE c.election_id = ? AND c.withdrawn_at IS NULL AND n.state = 'submitted'`, electionId)
  return row?.n ?? 0
}

async function moveTo(unit: UnitView, election: ElectionRow, step: Step): Promise<void> {
  unit.add({ sql: 'UPDATE elections_elections SET state = ?3, updated_at = ?4 WHERE id = ?1 AND state = ?2', params: [election.id, step.from, step.to, nowMs()] })
    .expect(1, { code: 'elections.election.moved', reason: 'Another run moved this election first.' })
  unit.audit({ action: 'update', record: ['elections.election', election.id], detail: { state: step.to } })
  if (step.to === 'nominations') {
    logEntry(unit, election.id, 'nominations-opened', { role: 'system' })
    queueNotice(unit, election.id, 'nominations-open')
  }
  if (step.from === 'nominations') {
    lapseUnsubmitted(unit, election.id)
    await recheckAtClose(unit, election.id, await contestsOf(election.id))
    logEntry(unit, election.id, 'nominations-closed', { role: 'system' })
  }
  if (step.to === 'voting') {
    logEntry(unit, election.id, 'voting-opened', { role: 'system' })
    unit.announce('elections.election.voting-opened', { electionId: election.id, entitledNow: (await entitledAccounts(election)).size }, { record: ['elections.election', election.id] })
    queueNotice(unit, election.id, 'voting-open')
    await queueReminder(unit, election)
  }
  if (step.to === 'closed') {
    const voted = await first<{ n: number }>('SELECT count(*) AS n FROM elections_register WHERE election_id = ? AND voted = 1', election.id)
    const eligible = (await entitledAccounts(election)).size
    unit.add({ sql: 'UPDATE elections_elections SET eligible_at_close = ?2 WHERE id = ?1 AND eligible_at_close IS NULL', params: [election.id, eligible] })
    logEntry(unit, election.id, 'voting-closed', { figures: { turnout: voted?.n ?? 0 }, role: 'system' })
    logEntry(unit, election.id, 'eligible-counted', { figures: { eligible }, role: 'system' })
    unit.announce('elections.election.voting-closed', { electionId: election.id, turnout: voted?.n ?? 0 }, { record: ['elections.election', election.id] })
  }
}

/** Every move now due for one election, in order, in the task's unit for it (a late run catches up). */
export async function advance(unit: UnitView, election: ElectionRow): Promise<void> {
  let current = election
  for (let step = nextStep(current); step; step = nextStep(current)) {
    if (step.to === 'voting' && await undecided(current.id)) return
    await moveTo(unit, current, step)
    current = { ...current, state: step.to }
  }
  if (current.state === 'declared' && await windowPassed(current)) await makeFinal(unit, current)
}
