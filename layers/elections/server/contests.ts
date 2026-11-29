// Contests on the ballot paper (EL-02): seats to fill, for now a position named in free text, or a
// motion. Contests change only before voting opens (E5); one is withdrawn, never deleted, once scheduled.
import { z } from 'zod'
import { all, first, newId, nowMs, refuse, useSetting } from '#kit'
import type { UnitView } from '#kit'
import { CONTEST_KINDS, LIMITS, METHODS, THRESHOLDS, VOTING } from '../shared/elections'
import type { ElectionRow } from './elections'
import { logEntry } from './log'

export const contestInput = z.object({
  kind: z.enum(CONTEST_KINDS),
  title: z.string().trim().min(1).max(LIMITS.title),
  motionText: z.string().trim().min(1).max(LIMITS.motionText).nullable().optional(),
  seats: z.number().int().min(1).max(LIMITS.seats).default(1),
  method: z.enum(METHODS).optional(),
  threshold: z.enum(THRESHOLDS).nullable().optional(),
  voting: z.enum(VOTING).default('ballot'),
  includeRon: z.boolean().optional(),
  candidateRefs: z.array(z.string().min(1).max(LIMITS.ref)).max(LIMITS.refs).optional(),
  proposersNeeded: z.number().int().min(0).max(LIMITS.supporters).default(0),
  secondersNeeded: z.number().int().min(0).max(LIMITS.supporters).default(0),
  termFrom: z.iso.date().nullable().optional(),
  termTo: z.iso.date().nullable().optional(),
  speakingMinutes: z.number().int().min(1).max(LIMITS.speakingMinutes).nullable().optional(),
})
export type ContestInput = z.infer<typeof contestInput>

export interface ContestRow {
  id: string
  electionId: string
  kind: 'seats' | 'motion'
  title: string
  subjectRef: string | null
  motionText: string | null
  seats: number
  method: string
  threshold: 'majority' | 'two-thirds' | 'three-quarters' | null
  voting: 'ballot' | 'show-of-hands'
  includeRon: boolean
  candidateRefs: string[]
  proposersNeeded: number
  secondersNeeded: number
  termFrom: string | null
  termTo: string | null
  speakingMinutes: number | null
  withdrawnAt: number | null
}

const COLUMNS = `id, election_id AS electionId, kind, title, subject_ref AS subjectRef, motion_text AS motionText, seats, method, threshold, voting,
  include_ron AS includeRon, candidate_refs AS candidateRefs, proposers_needed AS proposersNeeded, seconders_needed AS secondersNeeded,
  term_from AS termFrom, term_to AS termTo, speaking_minutes AS speakingMinutes, withdrawn_at AS withdrawnAt`
type Raw = Omit<ContestRow, 'includeRon' | 'candidateRefs'> & { includeRon: number, candidateRefs: string }
const row = (r: Raw): ContestRow => ({ ...r, includeRon: !!r.includeRon, candidateRefs: JSON.parse(r.candidateRefs) as string[] })

export async function contestsOf(electionId: string, options: { withdrawn?: boolean } = {}): Promise<ContestRow[]> {
  const rows = await all<Raw>(`SELECT ${COLUMNS} FROM elections_contests WHERE election_id = ? ${options.withdrawn ? '' : 'AND withdrawn_at IS NULL'} ORDER BY sort_order, id`, electionId)
  return rows.map(row)
}

export async function requireContest(id: string): Promise<ContestRow> {
  const found = await first<Raw>(`SELECT ${COLUMNS} FROM elections_contests WHERE id = ?`, id)
  if (!found) refuse('core.not-found', 'There is no such contest.', { status: 404 })
  return row(found!)
}

const BEFORE_VOTING = ['draft', 'scheduled', 'nominations', 'candidates'] as const
function refuseUnlessBeforeVoting(election: ElectionRow): void {
  if (!(BEFORE_VOTING as readonly string[]).includes(election.state))
    refuse('elections.contest.voting-begun', 'Voting has opened, so the ballot paper is fixed.', { status: 409 })
}

interface Shape { method: string, threshold: string | null, includeRon: boolean, motionText: string | null, seats: number, candidateRefs: string[] }

/** A seat contest takes a seat method and the theatre's defaults; a motion takes the motion method and a threshold. */
async function shapeOf(input: ContestInput): Promise<Shape> {
  if (input.kind === 'motion') {
    if (!input.motionText) refuse('elections.contest.motion-text', 'Give the motion\'s wording.', { status: 422, fields: { motionText: 'Needed for a motion.' } })
    return { method: 'motion', threshold: input.threshold ?? 'majority', includeRon: false, motionText: input.motionText!, seats: 1, candidateRefs: [] }
  }
  if (input.voting !== 'ballot') refuse('elections.contest.show-of-hands', 'Only a motion may be decided by a show of hands.', { status: 422, fields: { voting: 'Motions only.' } })
  const method = input.method ?? await useSetting('elections.counting.default-method') as string
  if (method === 'motion') refuse('elections.contest.method', 'A seat contest is counted by a seat method.', { status: 422, fields: { method: 'Choose a seat method.' } })
  const [ron, candidates] = await Promise.all([useSetting('elections.ballots.ron') as Promise<boolean>, useSetting('elections.defaults.candidates') as Promise<string[]>])
  return { method, threshold: null, includeRon: input.includeRon ?? ron, motionText: null, seats: input.seats, candidateRefs: input.candidateRefs ?? candidates }
}

export async function addContest(unit: UnitView, election: ElectionRow, input: ContestInput): Promise<string> {
  refuseUnlessBeforeVoting(election)
  const shape = await shapeOf(input)
  const id = newId('elc')
  unit.add({
    sql: `INSERT INTO elections_contests (id, election_id, kind, title, motion_text, seats, method, threshold, voting, include_ron, candidate_refs,
            proposers_needed, seconders_needed, term_from, term_to, speaking_minutes, sort_order, created_at, updated_at)
          SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16,
            (SELECT coalesce(max(sort_order), 0) + 1 FROM elections_contests WHERE election_id = ?2), ?17, ?17
          WHERE (SELECT count(*) FROM elections_contests WHERE election_id = ?2 AND withdrawn_at IS NULL) < ?18
            AND EXISTS (SELECT 1 FROM elections_elections WHERE id = ?2 AND state IN ('draft', 'scheduled', 'nominations', 'candidates'))`,
    params: [id, election.id, input.kind, input.title, shape.motionText, shape.seats, shape.method, shape.threshold, input.voting, shape.includeRon ? 1 : 0,
      JSON.stringify(shape.candidateRefs), input.proposersNeeded, input.secondersNeeded, input.termFrom ?? null, input.termTo ?? null, input.speakingMinutes ?? null, nowMs(), LIMITS.contests],
  }).expect(1, { code: 'elections.contest.too-many', reason: `An election holds at most ${LIMITS.contests} contests.` })
  if (election.state !== 'draft') logEntry(unit, election.id, 'changed', { figures: { contest: id } })
  unit.audit({ action: 'create', record: ['elections.contest', id] })
  return id
}

export async function updateContest(unit: UnitView, election: ElectionRow, contest: ContestRow, input: ContestInput): Promise<void> {
  refuseUnlessBeforeVoting(election)
  if (input.kind !== contest.kind) refuse('elections.contest.kind', 'A contest cannot change between seats and a motion.', { status: 422, fields: { kind: 'Withdraw it and add another.' } })
  const shape = await shapeOf(input)
  unit.add({
    sql: `UPDATE elections_contests SET title = ?2, motion_text = ?3, seats = ?4, method = ?5, threshold = ?6, voting = ?7, include_ron = ?8, candidate_refs = ?9,
            proposers_needed = ?10, seconders_needed = ?11, term_from = ?12, term_to = ?13, speaking_minutes = ?14, updated_at = ?15
          WHERE id = ?1 AND withdrawn_at IS NULL AND EXISTS (SELECT 1 FROM elections_elections WHERE id = ?16 AND state IN ('draft', 'scheduled', 'nominations', 'candidates'))`,
    params: [contest.id, input.title, shape.motionText, shape.seats, shape.method, shape.threshold, input.voting, shape.includeRon ? 1 : 0, JSON.stringify(shape.candidateRefs),
      input.proposersNeeded, input.secondersNeeded, input.termFrom ?? null, input.termTo ?? null, input.speakingMinutes ?? null, nowMs(), election.id],
  }).expect(1, { code: 'elections.contest.voting-begun', reason: 'Voting has opened, so the ballot paper is fixed.' })
  if (election.state !== 'draft') logEntry(unit, election.id, 'changed', { figures: { contest: contest.id } })
  unit.audit({ action: 'update', record: ['elections.contest', contest.id] })
}

/** E5: a draft's contest is deleted; a scheduled election's is withdrawn, until voting opens. */
export function withdrawContest(unit: UnitView, election: ElectionRow, contest: ContestRow): void {
  refuseUnlessBeforeVoting(election)
  if (election.state === 'draft') {
    unit.add({ sql: 'DELETE FROM elections_contests WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM elections_nominations WHERE contest_id = ?1)', params: [contest.id] })
      .expect(1, { code: 'elections.contest.has-nominations', reason: 'This contest has nominations.' })
  }
  else {
    unit.add({ sql: 'UPDATE elections_contests SET withdrawn_at = ?2, updated_at = ?2 WHERE id = ?1 AND withdrawn_at IS NULL', params: [contest.id, nowMs()] })
      .expect(1, { code: 'elections.contest.withdrawn', reason: 'This contest is already withdrawn.' })
    logEntry(unit, election.id, 'contest-withdrawn', { figures: { contest: contest.id } })
  }
  unit.audit({ action: 'update', record: ['elections.contest', contest.id], detail: { withdrawn: true } })
}
