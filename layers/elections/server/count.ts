// Counting a contest (EL-09, EL-10; part 3, C1 to C5, C7). A count reads the box, runs the method and
// is stored whole with a digest of what it read; a tie the rules cannot break waits for a lot.
import { z } from 'zod'
import { all, first, newId, nowMs, refuse } from '#kit'
import type { Actor, UnitView } from '#kit'
import { TIE_HOW } from '../shared/elections'
import { requireContest } from './contests'
import type { ContestRow } from './contests'
import { requireElection } from './elections'
import type { ElectionRow } from './elections'
import { sha256Hex } from './hash'
import { logEntry } from './log'
import { methodById, RON } from './methods'
import type { CountBallot, CountContest, CountingMethod, CountOutcome, CountResult, TieDraw } from './points/method'

export const tieInput = z.object({ how: z.enum(TIE_HOW), chosen: z.string().min(1).nullable().optional() })

interface Prepared { contest: ContestRow, election: ElectionRow, method: CountingMethod, ballots: CountBallot[], digest: string, shape: CountContest, ties: TieDraw[] }

async function digestOf(ballots: CountBallot[]): Promise<string> {
  return sha256Hex(ballots.map(b => JSON.stringify([b.spoilt ? 1 : 0, b.choices])).sort().join('\n'))
}

/** The options on the paper: valid candidates, those who withdrew once voting opened (excluded before stage 1), and RON. */
async function shapeOf(contest: ContestRow, election: ElectionRow): Promise<CountContest> {
  const rows = await all<{ id: string, state: string }>(`SELECT id, state FROM elections_nominations WHERE contest_id = ?1
    AND (state = 'valid' OR (state = 'withdrawn' AND withdrawn_at >= ?2)) ORDER BY id`, contest.id, election.votingOpensAt)
  const options = contest.kind === 'motion' ? [] : [...rows.map(r => r.id), ...(contest.includeRon ? [RON] : [])]
  return { seats: contest.seats, options, excluded: rows.filter(r => r.state === 'withdrawn').map(r => r.id), threshold: contest.threshold }
}

/** D4: after declaration a contest counts again only while its result is challenged, or set aside with none in its place. */
async function reopened(contestId: string): Promise<boolean> {
  const row = await first<{ open: number }>(`SELECT EXISTS (SELECT 1 FROM elections_results WHERE contest_id = ?1 AND state = 'provisional' AND challenges_open > 0)
    OR (EXISTS (SELECT 1 FROM elections_results WHERE contest_id = ?1 AND state = 'void') AND NOT EXISTS (SELECT 1 FROM elections_results WHERE contest_id = ?1 AND state <> 'void')) AS open`, contestId)
  return !!row?.open
}

/** C1, C7: the election is closed (or declared, for a recount), paper entry is finished, and the contest is decided by ballot. */
async function prepare(contestId: string, options: { recount?: boolean } = {}): Promise<Prepared> {
  const contest = await requireContest(contestId)
  const election = await requireElection(contest.electionId)
  const recounting = election.state === 'declared' && (options.recount ?? false) && await reopened(contest.id)
  if (election.state !== 'closed' && !recounting) refuse('elections.count.not-closed', 'Counting begins once voting has closed.', { status: 409 })
  if (contest.withdrawnAt !== null || contest.voting !== 'ballot') refuse('elections.count.no-ballot', 'This contest has no ballot to count.', { status: 409 })
  const inPerson = await first('SELECT 1 AS x FROM elections_register WHERE election_id = ? AND channel = \'in-person\' LIMIT 1', election.id)
  if (inPerson && election.paperEntryDoneAt === null) refuse('elections.count.paper-entry-open', 'Finish entering the paper ballots first.', { status: 409 })
  const method = await methodById(contest.method)
  if (!method) refuse('elections.count.no-method', 'The method this contest counts by is not available.', { status: 409, remedy: 'Switch on the module that provides it.' })
  const raw = await all<{ choices: string, spoilt: number }>('SELECT choices, spoilt FROM elections_ballots WHERE contest_id = ?', contest.id)
  const ballots = raw.map(b => ({ choices: JSON.parse(b.choices) as string[], spoilt: !!b.spoilt }))
  const draws = await all<{ stage: number, among: string, chosen: string }>('SELECT stage, among, chosen FROM elections_tie_draws WHERE contest_id = ? ORDER BY created_at, id', contest.id)
  const ties = draws.map(d => ({ stage: d.stage, among: JSON.parse(d.among) as string[], chosen: d.chosen }))
  return { contest, election, method: method!, ballots, digest: await digestOf(ballots), shape: await shapeOf(contest, election), ties }
}

interface CountRow { id: string, methodVersion: string, ballotDigest: string, outcome: string }

/** A contest's latest count, the newest that no recount has replaced, read as the given columns. */
export function latestCountOf<T>(contestId: string, columns: string): Promise<T | null> {
  return first<T>(`SELECT ${columns} FROM elections_counts c WHERE contest_id = ?
    AND NOT EXISTS (SELECT 1 FROM elections_counts r WHERE r.recount_of = c.id) ORDER BY created_at DESC, id DESC LIMIT 1`, contestId)
}

const latestCount = (contestId: string) => latestCountOf<CountRow>(contestId, 'id, method_version AS methodVersion, ballot_digest AS ballotDigest, outcome')

type Counted = { countId: string, outcome: CountOutcome } | { tieNeeded: NonNullable<CountResult['tieNeeded']> }

/** EL-09: the count, stored with its digest; a recount of the same ballots must agree (C4). */
export async function countContest(unit: UnitView, actor: Actor, contestId: string): Promise<{ countId: string } | { tieNeeded: NonNullable<CountResult['tieNeeded']> }> {
  const counted = await runCount(unit, actor, await prepare(contestId))
  return 'tieNeeded' in counted ? counted : { countId: counted.countId }
}

/** EL-25: a recount after declaration, for a challenged or set-aside result. */
export async function recountContest(unit: UnitView, actor: Actor, contestId: string): Promise<Counted> {
  return runCount(unit, actor, await prepare(contestId, { recount: true }))
}

async function runCount(unit: UnitView, actor: Actor, p: Prepared): Promise<Counted> {
  const result = p.method.count(p.ballots, p.shape, p.ties)
  if (result.tieNeeded) {
    markTie(unit, p.contest.id, result.tieNeeded.stage)
    return { tieNeeded: result.tieNeeded }
  }
  const previous = await latestCount(p.contest.id)
  if (previous && previous.ballotDigest === p.digest && previous.methodVersion === p.method.version && previous.outcome !== JSON.stringify(result.outcome))
    throw new Error(`elections: a recount of contest ${p.contest.id} disagrees with count ${previous.id} over the same ballots`)
  const id = newId('elk')
  const blank = p.ballots.filter(b => !b.spoilt && !b.choices.length).length
  const invalid = p.ballots.filter(b => b.spoilt).length
  unit.add({
    sql: `INSERT INTO elections_counts (id, contest_id, method, method_version, ballot_digest, ballots, blank, invalid, quota, stages, outcome, run_by, recount_of, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    params: [id, p.contest.id, p.method.id, p.method.version, p.digest, p.ballots.length, blank, invalid, result.quota ?? null, JSON.stringify(result.stages),
      JSON.stringify(result.outcome), actor.accountId, previous?.id ?? null, nowMs()],
  })
  unit.add({ sql: 'UPDATE elections_contests SET tie_waiting_at = NULL WHERE id = ? AND tie_waiting_at IS NOT NULL', params: [p.contest.id] })
  logEntry(unit, p.election.id, 'counted', { figures: { ballots: p.ballots.length, blank, invalid, stages: result.stages.length }, role: 'returning-officer' })
  unit.audit({ action: 'create', record: ['elections.contest', p.contest.id], detail: { count: id } })
  return { countId: id, outcome: result.outcome }
}

// The first time a count stops at a tie, the contest waits for a lot until a count is stored.
function markTie(unit: UnitView, contestId: string, stage: number): void {
  unit.add({ sql: 'UPDATE elections_contests SET tie_waiting_at = ?1, updated_at = ?1 WHERE id = ?2 AND tie_waiting_at IS NULL', params: [nowMs(), contestId] })
  unit.audit({ action: 'update', record: ['elections.contest', contestId], detail: { tieWaiting: stage } })
}

function draw(among: string[]): string {
  const [n] = crypto.getRandomValues(new Uint32Array(1))
  return among[n! % among.length]!
}

/** EL-10, C5: the lot for the tie the count stopped at, drawn in the app or entered from the room. */
export async function resolveTie(unit: UnitView, actor: Actor, contestId: string, input: z.infer<typeof tieInput>): Promise<{ stage: number, among: string[], chosen: string }> {
  const p = await prepare(contestId, { recount: true })
  const tie = p.method.count(p.ballots, p.shape, p.ties).tieNeeded
  if (!tie) refuse('elections.count.no-tie', 'The count is not waiting for a lot.', { status: 409 })
  if (input.how === 'room' && (!input.chosen || !tie!.among.includes(input.chosen)))
    refuse('elections.count.not-tied', 'Choose one of the tied options.', { status: 422, fields: { chosen: 'One of those tied.' } })
  const chosen = input.how === 'app' ? draw(tie!.among) : input.chosen!
  unit.add({
    sql: 'INSERT INTO elections_tie_draws (id, contest_id, stage, among, chosen, how, recorded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    params: [newId('elt'), p.contest.id, tie!.stage, JSON.stringify(tie!.among), chosen, input.how, actor.accountId, nowMs()],
  })
  logEntry(unit, p.election.id, 'tie-drawn', { figures: { stage: tie!.stage, among: tie!.among.length }, role: 'returning-officer' })
  unit.audit({ action: 'create', record: ['elections.contest', p.contest.id], detail: { how: input.how } })
  return { stage: tie!.stage, among: tie!.among, chosen }
}

/** The latest count of a contest for its officials, with the options' ballot names. */
export async function countView(contestId: string): Promise<Record<string, unknown> | null> {
  const row = await latestCountOf<Record<string, string | number | null>>(contestId, 'id, method, method_version AS methodVersion, ballots, blank, invalid, quota, stages, outcome, created_at AS countedAt')
  if (!row) return null
  const names = await all<{ id: string, ballotName: string }>('SELECT id, ballot_name AS ballotName FROM elections_nominations WHERE contest_id = ?', contestId)
  return { ...row, stages: JSON.parse(row.stages as string), outcome: JSON.parse(row.outcome as string), names: Object.fromEntries(names.map(n => [n.id, n.ballotName])) }
}
