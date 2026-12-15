// Subjects of seat contests (EL-26; part 4, D6): what the contest form may pick, the defaults a subject
// gives, and applying a result to it. A subject whose module is off is simply absent: the result waits.
import { all, createUnit, first, isRefusal, nowMs, refuse, usePoint } from '#kit'
import type { Actor, UnitView } from '#kit'
import { logEntry } from './log'
import type { SubjectOptionView as SubjectOption } from '../shared/views'
import type { ElectionSubject, SubjectResult } from './points/subject'

async function subjects(): Promise<{ id: string, value: ElectionSubject }[]> {
  return (await usePoint<ElectionSubject>('elections.subject')).map(c => ({ id: c.id, value: c.value }))
}

/** The contribution a reference names, while its module is on. */
export async function subjectOf(ref: string): Promise<ElectionSubject | null> {
  const kind = ref.slice(0, ref.lastIndexOf(':'))
  return (await subjects()).find(s => s.id === kind)?.value ?? null
}

/** Screen 14a: every subject the returning officer may pick, with the defaults each gives the contest. */
export async function subjectOptions(search?: string): Promise<SubjectOption[]> {
  const out: SubjectOption[] = []
  for (const { id, value } of await subjects()) {
    for (const o of await value.options(search)) {
      const [seats, candidateRefs, term] = await Promise.all([value.seats(o.ref), value.candidateRefs(o.ref), value.term(o.ref)])
      out.push({ ...o, kind: id, kindLabel: value.label, seats, candidateRefs, term })
    }
  }
  return out
}

/** A subject named on a contest must be one a module on offers now, and only a seat contest has one. */
export async function checkSubject(kind: 'seats' | 'motion', ref: string | null | undefined): Promise<ElectionSubject | null> {
  if (!ref) return null
  if (kind === 'motion') refuse('elections.contest.subject', 'A motion fills no post.', { status: 422, fields: { subjectRef: 'Seat contests only.' } })
  const subject = await subjectOf(ref)
  if (!subject || !await subject.describe(ref)) refuse('elections.contest.subject', 'There is no such post to elect to.', { status: 422, fields: { subjectRef: 'Choose one from the list.' } })
  return subject
}

/** The subject's label and link for a contest, or null for a free-text position or a module that is off. */
export async function describeSubject(ref: string | null): Promise<{ label: string, href?: string } | null> {
  if (!ref) return null
  return (await subjectOf(ref))?.describe(ref) ?? null
}

/** What applying needs of a contest; structural, so contests.ts can import this file. */
interface ContestRow { id: string, electionId: string, subjectRef: string | null, termFrom: string | null, termTo: string | null }

interface FinalRow { id: string, elected: string, unfilled: number, quorate: number }

/** The returning officer in office for the election: who an applied result's terms are recorded by. */
async function returningOfficer(electionId: string): Promise<string> {
  const row = await first<{ accountId: string }>('SELECT account_id AS accountId FROM elections_officials WHERE election_id = ? AND role = \'returning-officer\' AND ended_at IS NULL ORDER BY created_at LIMIT 1', electionId)
  return row?.accountId ?? refuse('elections.result.no-officer', 'This election has no returning officer to record the result.', { status: 409, remedy: 'Appoint one first.' })
}

async function subjectResult(contest: ContestRow, result: Pick<FinalRow, 'id' | 'elected' | 'unfilled'>, subject: ElectionSubject, by?: string): Promise<SubjectResult> {
  const nominations = JSON.parse(result.elected) as string[]
  const accounts = new Map((await all<{ id: string, accountId: string }>('SELECT id, account_id AS accountId FROM elections_nominations WHERE contest_id = ?', contest.id)).map(n => [n.id, n.accountId]))
  const term = contest.termFrom ? null : await subject.term(contest.subjectRef!)
  return {
    resultId: result.id, contestId: contest.id, unfilled: result.unfilled,
    elected: nominations.map((n, i) => ({ accountId: accounts.get(n)!, order: i + 1 })),
    termFrom: contest.termFrom ?? term?.from ?? null, termTo: contest.termFrom ? contest.termTo : term?.to ?? null,
    by: by ?? await returningOfficer(contest.electionId),
  }
}

/** D6 at declaration: the subject tries the result in a unit that is never committed, so a clash refuses now. */
export async function tryApply(contest: ContestRow, result: { elected: string[], unfilled: number }): Promise<void> {
  const subject = contest.subjectRef ? await subjectOf(contest.subjectRef) : null
  if (!subject || !result.elected.length) return
  await subject.apply(createUnit().view(), contest.subjectRef!, await subjectResult(contest, { id: '', elected: JSON.stringify(result.elected), unfilled: result.unfilled }, subject))
}

/** Applies one final result in the caller's unit, marking it applied; false if its subject is absent or refuses. */
export async function applyResult(unit: UnitView, contest: ContestRow, result: FinalRow, options: { by?: string } = {}): Promise<boolean> {
  const subject = contest.subjectRef ? await subjectOf(contest.subjectRef) : null
  if (!subject || !result.quorate) return false
  const shaped = await subjectResult(contest, result, subject, options.by)
  try {
    if (shaped.elected.length) await subject.apply(createUnit().view(), contest.subjectRef!, shaped)
  }
  catch (error) {
    if (options.by || !isRefusal(error)) throw error
    return false
  }
  if (shaped.elected.length) await subject.apply(unit, contest.subjectRef!, shaped)
  unit.add({ sql: 'UPDATE elections_results SET applied = 1, updated_at = ?2 WHERE id = ?1 AND state = \'final\' AND applied = 0', params: [result.id, nowMs()] })
    .expect(1, { code: 'elections.result.applied', reason: 'This result has already been applied.' })
  logEntry(unit, contest.electionId, 'applied', { figures: { contest: contest.id }, role: options.by ? 'returning-officer' : 'system' })
  unit.audit({ action: 'update', record: ['elections.result', result.id], detail: { applied: true } })
  return true
}

/** The results a final unit makes final, for applying in that unit. */
export async function resultsToFinalise(electionId: string): Promise<(FinalRow & { contestId: string })[]> {
  return all<FinalRow & { contestId: string }>(`SELECT r.id, r.contest_id AS contestId, r.elected, r.unfilled, r.quorate FROM elections_results r
    JOIN elections_contests c ON c.id = r.contest_id WHERE c.election_id = ? AND r.state = 'provisional' AND r.challenges_open = 0 AND c.subject_ref IS NOT NULL`, electionId)
}

/** EL-26: a final, unapplied result is applied by the returning officer once its subject is on again. */
export async function applyLater(unit: UnitView, actor: Actor, resultId: string): Promise<void> {
  const result = await first<FinalRow & { contestId: string, state: string, applied: number }>(
    'SELECT id, contest_id AS contestId, elected, unfilled, quorate, state, applied FROM elections_results WHERE id = ?', resultId)
  if (!result) refuse('core.not-found', 'There is no such result.', { status: 404 })
  if (result!.state !== 'final' || result!.applied || !result!.quorate) refuse('elections.result.applied', 'Only a final result not yet applied can be applied.', { status: 409 })
  const contest = await first<ContestRow>('SELECT id, election_id AS electionId, subject_ref AS subjectRef, term_from AS termFrom, term_to AS termTo FROM elections_contests WHERE id = ?', result!.contestId)
  if (!contest?.subjectRef || !await subjectOf(contest.subjectRef))
    refuse('elections.result.no-subject', 'What this result fills is not available.', { status: 409, remedy: 'An admin switches the module that owns it back on.' })
  await applyResult(unit, contest!, result!, { by: actor.accountId ?? refuse('core.access.denied', 'Only a person applies a result.', { status: 403 }) })
}
