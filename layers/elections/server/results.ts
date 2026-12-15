// Declaring every result at once and making them final (EL-11; part 3, C6, C7, D1, D4, E6). A result
// is provisional for the challenge window, then final; it never changes after that (D5).
import { all, first, newId, nowMs, refuse } from '#kit'
import type { Actor, UnitView } from '#kit'
import { LIMITS } from '../shared/elections'
import { contestsOf } from './contests'
import type { ContestRow } from './contests'
import { latestCountOf } from './count'
import { carriedBy } from './counting/motion'
import type { ElectionRow } from './elections'
import { logEntry } from './log'
import { queueNotice } from './notice-kinds'
import { RON } from './methods'
import { applyResult, describeSubject, resultsToFinalise, tryApply } from './subjects'
import type { CountOutcome } from './points/method'

const SECOND = 1000 // not-policy: milliseconds in a second

export interface Declared { countId: string | null, elected: string[], unfilled: number, carried: boolean | null }

/** E6: a seat contest without RON and no more valid candidates than seats is returned unopposed. */
export async function unopposed(contest: ContestRow): Promise<string[] | null> {
  if (contest.kind !== 'seats' || contest.includeRon) return null
  // N7: one who withdrew once voting opened still counts here, so the contest stays on the paper.
  const rows = await all<{ id: string, state: string }>(`SELECT n.id, n.state FROM elections_nominations n JOIN elections_elections e ON e.id = ?2
    WHERE n.contest_id = ?1 AND (n.state = 'valid' OR (n.state = 'withdrawn' AND n.withdrawn_at >= e.voting_opens_at)) ORDER BY n.ballot_name, n.id`, contest.id, contest.electionId)
  return rows.length <= contest.seats ? rows.filter(r => r.state === 'valid').map(r => r.id) : null
}

/** C6: turnout against the election's quorum, a share being of those entitled at close (R5). */
function quorate(election: ElectionRow, turnout: number): boolean {
  if (election.quorumKind === 'none') return true
  if (election.quorumKind === 'count') return turnout >= election.quorumValue!
  return turnout * LIMITS.share >= election.quorumValue! * (election.eligibleAtClose ?? 0)
}

async function latestOutcome(contestId: string): Promise<{ id: string, outcome: CountOutcome } | null> {
  const row = await latestCountOf<{ id: string, outcome: string }>(contestId, 'id, outcome')
  return row ? { id: row.id, outcome: JSON.parse(row.outcome) as CountOutcome } : null
}

/** One contest's result: unopposed, by show of hands (the latest tally), or by its latest count. */
async function resultOf(contest: ContestRow): Promise<Declared> {
  const returned = await unopposed(contest)
  if (returned) return { countId: null, elected: returned, unfilled: contest.seats - returned.length, carried: null }
  if (contest.voting === 'show-of-hands') {
    const tally = await first<{ for: number, against: number }>('SELECT "for", against FROM elections_tallies WHERE contest_id = ? ORDER BY created_at DESC, id DESC LIMIT 1', contest.id)
    if (!tally) refuse('elections.declare.no-tally', `Record the show of hands for ${contest.title} first.`, { status: 409 })
    return { countId: null, elected: [], unfilled: 0, carried: carriedBy(contest.threshold, tally!.for, tally!.against) }
  }
  const count = await latestOutcome(contest.id)
  if (!count) refuse('elections.declare.uncounted', `Count ${contest.title} first.`, { status: 409 })
  return declaredFrom(contest, count!.id, count!.outcome)
}

/** What a count declares: RON is never among the elected. */
export function declaredFrom(contest: ContestRow, countId: string, outcome: CountOutcome): Declared {
  return { countId, elected: outcome.elected.filter(id => id !== RON), unfilled: outcome.unfilled, carried: contest.kind === 'motion' ? !!outcome.carried : null }
}

/** C6: an inquorate contest leaves its seats unfilled and its motion not carried. */
export function inquorate(contest: ContestRow, found: Declared): Declared {
  return { ...found, elected: [], unfilled: contest.kind === 'seats' ? contest.seats : 0, carried: contest.kind === 'motion' ? false : null }
}

export function addResult(unit: UnitView, contest: ContestRow, r: Declared, figures: { quorate: boolean, turnout: number, at: number }): void {
  const carried = r.carried === null ? null : r.carried ? 1 : 0
  unit.add({
    sql: `INSERT INTO elections_results (id, contest_id, count_id, state, elected, unfilled, carried, quorate, turnout, declared_at, created_at, updated_at)
          VALUES (?, ?, ?, 'provisional', ?, ?, ?, ?, ?, ?, ?, ?)`,
    params: [newId('elr'), contest.id, r.countId, JSON.stringify(r.elected), r.unfilled, carried, figures.quorate ? 1 : 0, figures.turnout, figures.at, figures.at, figures.at],
  })
}

/** EL-11, D1: every contest of a closed election is declared in one unit, so no result is known early. */
export async function declare(unit: UnitView, actor: Actor, election: ElectionRow): Promise<void> {
  if (election.state !== 'closed') refuse('elections.declare.not-closed', 'Results are declared once voting has closed.', { status: 409 })
  const turnout = (await first<{ n: number }>('SELECT count(*) AS n FROM elections_register WHERE election_id = ? AND voted = 1', election.id))?.n ?? 0
  const isQuorate = quorate(election, turnout)
  const at = nowMs()
  const contests = await contestsOf(election.id)
  for (const contest of contests) {
    const found = await resultOf(contest)
    const result = isQuorate ? found : inquorate(contest, found)
    await tryApply(contest, result)
    addResult(unit, contest, result, { quorate: isQuorate, turnout, at })
  }
  unit.add({ sql: 'UPDATE elections_elections SET state = \'declared\', updated_at = ?2 WHERE id = ?1 AND state = \'closed\'', params: [election.id, at] })
    .expect(1, { code: 'elections.declare.not-closed', reason: 'Results are declared once voting has closed.' })
  logEntry(unit, election.id, 'declared', { figures: { contests: contests.length, quorate: isQuorate ? 1 : 0, turnout }, role: 'returning-officer' })
  unit.announce('elections.election.declared', { electionId: election.id }, { record: ['elections.election', election.id] })
  queueNotice(unit, election.id, 'results-declared')
  unit.audit({ action: 'update', record: ['elections.election', election.id], detail: { state: 'declared', by: actor.accountId ? 'person' : 'system' } })
}

/**
 * D4: the challenge window has passed for every provisional result and none has a challenge open. E2: a result set
 * aside with nothing in its place holds the election for a fresh window from the setting aside, so a recount can come.
 */
export async function windowPassed(election: ElectionRow): Promise<boolean> {
  const row = await first<{ waiting: number, open: number }>(`SELECT
      coalesce(sum(r.state = 'provisional' AND r.declared_at + ?2 > ?3), 0)
        + coalesce(sum(r.state = 'void' AND r.void_at + ?2 > ?3 AND NOT EXISTS (SELECT 1 FROM elections_results n WHERE n.contest_id = r.contest_id AND n.state <> 'void')), 0) AS waiting,
      coalesce(sum(r.challenges_open), 0) AS open
    FROM elections_results r JOIN elections_contests c ON c.id = r.contest_id WHERE c.election_id = ?1 AND r.state IN ('provisional', 'void')`, election.id, election.challengeForSeconds * SECOND, nowMs())
  return !!row && !row.waiting && !row.open
}

/** EL-11, EL-26: the task makes every provisional result final when the window ends, applying each to its subject. */
export async function makeFinal(unit: UnitView, election: ElectionRow): Promise<void> {
  const at = nowMs()
  const toApply = await resultsToFinalise(election.id)
  unit.add({
    sql: `UPDATE elections_results SET state = 'final', final_at = ?2, updated_at = ?2
          WHERE state = 'provisional' AND challenges_open = 0 AND contest_id IN (SELECT id FROM elections_contests WHERE election_id = ?1)`,
    params: [election.id, at],
  })
  unit.add({ sql: 'UPDATE elections_elections SET state = \'final\', updated_at = ?2 WHERE id = ?1 AND state = \'declared\'', params: [election.id, at] })
    .expect(1, { code: 'elections.election.moved', reason: 'Another run moved this election first.' })
  logEntry(unit, election.id, 'made-final', { role: 'system' })
  const contests = new Map((await contestsOf(election.id)).map(c => [c.id, c]))
  for (const result of toApply) await applyResult(unit, contests.get(result.contestId)!, result)
  unit.audit({ action: 'update', record: ['elections.election', election.id], detail: { state: 'final' } })
  unit.announce('elections.election.final', { electionId: election.id }, { record: ['elections.election', election.id] })
}

export interface PublicResult {
  resultId: string
  contestId: string
  title: string
  kind: string
  seats: number
  state: string
  elected: { id: string, ballotName: string, former?: true }[]
  unfilled: number
  carried: boolean | null
  quorate: boolean
  voidReason: string | null
  applied: boolean
  subject: { label: string, href?: string } | null
  challengesOpen: number
  /** EL-25: while provisional, when its challenge window ends. */
  challengeUntil: number | null
  /** A motion's votes for, against and abstaining, from its count or its show of hands; null for seats. */
  figures: MotionFigures | null
}

export interface MotionFigures { for: number, against: number, abstain: number }

/** Each motion result's figures, set-wise: the counts' first stage, or each show of hands' latest tally. */
async function motionFigures(motions: { resultId: string, contestId: string, countId: string | null }[]): Promise<Map<string, MotionFigures>> {
  const out = new Map<string, MotionFigures>()
  if (!motions.length) return out
  const counted = motions.filter(m => m.countId)
  const [counts, tallies] = await Promise.all([
    all<{ id: string, stages: string }>('SELECT id, stages FROM elections_counts WHERE id IN (SELECT value FROM json_each(?1))', JSON.stringify(counted.map(m => m.countId))),
    all<MotionFigures & { contestId: string }>(`SELECT t.contest_id AS contestId, t."for", t.against, t.abstain FROM elections_tallies t
      WHERE t.contest_id IN (SELECT value FROM json_each(?1))
        AND NOT EXISTS (SELECT 1 FROM elections_tallies n WHERE n.contest_id = t.contest_id AND (n.created_at > t.created_at OR (n.created_at = t.created_at AND n.id > t.id)))`,
    JSON.stringify(motions.filter(m => !m.countId).map(m => m.contestId))),
  ])
  const totals = new Map(counts.map((c) => {
    const first = (JSON.parse(c.stages) as { totals?: { yes: number, no: number, abstain: number } }[])[0]?.totals
    return [c.id, first ? { for: first.yes, against: first.no, abstain: first.abstain } : null] as const
  }))
  for (const m of motions) {
    const found = m.countId ? totals.get(m.countId) : tallies.find(t => t.contestId === m.contestId)
    if (found) out.set(m.resultId, { for: found.for, against: found.against, abstain: found.abstain })
  }
  return out
}

/** Screen 9: each contest's live result, or its void one, with the elected by ballot name. */
export async function resultsOf(election: ElectionRow): Promise<{ results: PublicResult[], turnout: number | null, eligible: number | null }> {
  const rows = await all<{ resultId: string, contestId: string, countId: string | null, title: string, kind: string, seats: number, state: string, elected: string, unfilled: number, carried: number | null, quorate: number, turnout: number, voidReason: string | null, applied: number, subjectRef: string | null, challengesOpen: number, declaredAt: number | null }>(
    `SELECT r.id AS resultId, r.contest_id AS contestId, r.count_id AS countId, c.title, c.kind, c.seats, r.state, r.elected, r.unfilled, r.carried, r.quorate, r.turnout, r.void_reason AS voidReason,
        r.applied, c.subject_ref AS subjectRef, r.challenges_open AS challengesOpen, r.declared_at AS declaredAt
       FROM elections_results r JOIN elections_contests c ON c.id = r.contest_id WHERE c.election_id = ? ORDER BY c.sort_order, c.id, r.state = 'void', r.created_at`, election.id)
  const names = new Map((await all<{ id: string, ballotName: string, erased: number }>(`SELECT n.id, n.ballot_name AS ballotName,
      EXISTS (SELECT 1 FROM core_accounts a WHERE a.id = n.account_id AND a.anonymised_at IS NOT NULL) AS erased
    FROM elections_nominations n JOIN elections_contests c ON c.id = n.contest_id WHERE c.election_id = ?`, election.id)).map(n => [n.id, n]))
  const figures = await motionFigures(rows.filter(r => r.kind === 'motion'))
  const results = await Promise.all(rows.map(async ({ turnout: _, subjectRef, declaredAt, countId: _count, ...r }) => ({
    ...r,
    figures: figures.get(r.resultId) ?? null,
    challengeUntil: r.state === 'provisional' && declaredAt !== null ? declaredAt + election.challengeForSeconds * SECOND : null, carried: r.carried === null ? null : !!r.carried, quorate: !!r.quorate, applied: !!r.applied, subject: await describeSubject(subjectRef),
    elected: (JSON.parse(r.elected) as string[]).map(id => ({ id, ballotName: names.get(id)?.ballotName ?? '', ...(names.get(id)?.erased ? { former: true as const } : {}) })),
  })))
  return { results, turnout: rows[0]?.turnout ?? null, eligible: election.eligibleAtClose }
}
