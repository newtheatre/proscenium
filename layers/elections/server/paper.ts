// Paper ballots and shows of hands (EL-28, EL-29; rules B8, C1, C7). Papers go in by contest in
// batches of at least the minimum group, shuffled, never more than were handed over in person.
import { first, newId, nowMs, refuse, useSetting } from '#kit'
import type { Actor, UnitView } from '#kit'
import { requireContest } from './contests'
import type { ContestRow } from './contests'
import { ballots } from './db/schema'
import { requireElection } from './elections'
import type { ElectionRow } from './elections'
import type { PapersInput, TallyInput } from './input'
import { logEntry } from './log'
import { invalidChoices } from './methods'
import { actingRole } from './officials'
import { paperOf, shuffled } from './voting'

const HANDED = 'SELECT count(*) FROM elections_register WHERE election_id = ?1 AND voted = 1 AND channel = \'in-person\''
const ENTERED = 'SELECT count(*) FROM elections_ballots WHERE contest_id = ?2 AND source = \'paper\''

function entryOpen(election: ElectionRow): void {
  if (election.paperEntryDoneAt !== null) refuse('elections.paper-entry.finished', 'Paper entry is finished for this election.', { status: 409 })
  if (election.state !== 'voting' && election.state !== 'closed') refuse('elections.paper-entry.not-open', 'Papers are entered from when voting opens until the count.', { status: 409 })
}

async function checkBatch(election: ElectionRow, contest: ContestRow, input: PapersInput): Promise<void> {
  const onPaper = (await paperOf(election)).find(c => c.contestId === contest.id)
  if (!onPaper) refuse('elections.paper.not-on-paper', 'This contest is not on the paper.', { status: 409 })
  const left = (await first<{ n: number }>(`SELECT (${HANDED}) - (${ENTERED}) AS n`, election.id, contest.id))?.n ?? 0
  if (input.papers.length > left) refuse('elections.paper.too-many', `Only ${left} more papers were handed over for this contest.`, { status: 409 })
  const least = Math.min(await useSetting('elections.secrecy.minimum-group') as number, left)
  if (input.papers.length < least) refuse('elections.paper.batch-small', `Enter at least ${least} papers at once, so no batch can be traced to a voter.`, { status: 422 })
  const fields: Record<string, string> = {}
  for (const [i, paper] of input.papers.entries()) {
    const wrong = paper.spoilt ? null : await invalidChoices(paper.choices, onPaper!)
    if (wrong) fields[`papers.${i}`] = wrong
  }
  if (Object.keys(fields).length) refuse('elections.paper.invalid', 'Some papers need looking at again; mark a paper spoilt if it cannot be read.', { status: 422, fields })
}

/** EL-28: one batch for one contest, checked whole and shuffled before it goes in the box. */
export async function enterPapers(unit: UnitView, contestId: string, input: PapersInput): Promise<void> {
  const contest = await requireContest(contestId)
  const election = await requireElection(contest.electionId)
  entryOpen(election)
  await checkBatch(election, contest, input)
  unit.add({
    sql: `UPDATE elections_elections SET updated_at = ?4 WHERE id = ?1 AND paper_entry_done_at IS NULL AND state IN ('voting', 'closed')
            AND (${ENTERED}) + ?3 <= (${HANDED})`,
    params: [election.id, contest.id, input.papers.length, nowMs()],
  }).expect(1, { code: 'elections.paper.too-many', reason: 'Someone else entered papers for this contest at the same time; check the count and enter the rest.' })
  unit.insertSet(ballots, shuffled(input.papers).map(p => ({ electionId: election.id, contestId: contest.id, choices: p.spoilt ? [] : p.choices, source: 'paper' as const, spoilt: p.spoilt })))
  unit.audit({ action: 'create', record: ['elections.contest', contest.id], detail: { papers: input.papers.length } })
}

/** C1: the returning officer marks paper entry finished once voting has closed, so counting can begin. */
export async function finishPaperEntry(unit: UnitView, election: ElectionRow): Promise<void> {
  if (election.paperEntryDoneAt !== null) refuse('elections.paper-entry.finished', 'Paper entry is finished for this election.', { status: 409 })
  if (election.state !== 'closed') refuse('elections.paper-entry.not-closed', 'Paper entry is finished once voting has closed.', { status: 409 })
  const handed = (await first<{ n: number }>(`SELECT (${HANDED}) AS n`, election.id))?.n ?? 0
  unit.add({
    sql: 'UPDATE elections_elections SET paper_entry_done_at = ?2, updated_at = ?2 WHERE id = ?1 AND state = \'closed\' AND paper_entry_done_at IS NULL',
    params: [election.id, nowMs()],
  }).expect(1, { code: 'elections.paper-entry.finished', reason: 'Paper entry is finished for this election.' })
  logEntry(unit, election.id, 'paper-entry-finished', { figures: { handedOver: handed }, role: 'returning-officer' })
  unit.audit({ action: 'update', record: ['elections.election', election.id], detail: { paperEntryDone: true } })
}

/** EL-29, C7: a show of hands on a motion; a correction is another tally and the latest counts. */
export async function recordTally(unit: UnitView, actor: Actor, contestId: string, input: TallyInput): Promise<void> {
  const contest = await requireContest(contestId)
  if (contest.voting !== 'show-of-hands' || contest.withdrawnAt !== null) refuse('elections.tally.not-show-of-hands', 'This contest is decided by ballot, not a show of hands.', { status: 409 })
  const election = await requireElection(contest.electionId)
  if (election.state !== 'voting' && election.state !== 'closed') refuse('elections.tally.not-open', 'A show of hands is recorded from when voting opens until the results are declared.', { status: 409 })
  const id = newId('elh')
  unit.add({
    sql: 'INSERT INTO elections_tallies (id, contest_id, "for", against, abstain, entered_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    params: [id, contest.id, input.for, input.against, input.abstain, actor.accountId, nowMs()],
  })
  logEntry(unit, election.id, 'tally-recorded', { figures: { contest: contest.id, ...input }, role: await actingRole(actor, election.id) })
  unit.audit({ action: 'create', record: ['elections.contest', contest.id], detail: { tally: id } })
}
