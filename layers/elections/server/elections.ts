// Elections and their timetable (EL-02, EL-04; part 3, rules E2 to E5). Times are instants in UTC
// milliseconds, shown in the theatre's time zone (0014). A draft is seen only in the console.
import { z } from 'zod'
import { all, first, newId, nowMs, refuse, useSetting } from '#kit'
import type { Actor, UnitView } from '#kit'
import { AUDIENCES, LIMITS, QUORUM_KINDS } from '../shared/elections'
import type { ElectionState } from '../shared/elections'
import { logEntry } from './log'

const instant = z.number().int().positive()
const SECOND = 1000 // not-policy: milliseconds in a second

export const electionInput = z.object({
  title: z.string().trim().min(1).max(LIMITS.title),
  notice: z.string().trim().max(LIMITS.notice).nullable().optional(),
  electorateRefs: z.array(z.string().min(1).max(LIMITS.ref)).min(1).max(LIMITS.refs).optional(),
  nominationsOpenAt: instant.nullable().optional(),
  nominationsCloseAt: instant.nullable().optional(),
  votingOpensAt: instant,
  votingClosesAt: instant,
  meetingAt: instant.nullable().optional(),
  meetingVenueId: z.string().min(1).nullable().optional(),
  quorumKind: z.enum(QUORUM_KINDS).default('none'),
  quorumValue: z.number().int().min(1).max(LIMITS.share).nullable().optional(),
  resultsAudience: z.enum(AUDIENCES).optional(),
  receipts: z.boolean().optional(),
})
export type ElectionInput = z.infer<typeof electionInput>

export interface ElectionRow {
  id: string
  title: string
  notice: string | null
  state: ElectionState
  electorateRefs: string[]
  noticeAt: number | null
  nominationsOpenAt: number | null
  nominationsCloseAt: number | null
  votingOpensAt: number
  votingClosesAt: number
  meetingAt: number | null
  meetingVenueId: string | null
  quorumKind: 'none' | 'count' | 'share'
  quorumValue: number | null
  receipts: boolean
  resultsAudience: 'members' | 'public'
  challengeForSeconds: number
  cancelledReason: string | null
  paperEntryDoneAt: number | null
  eligibleAtClose: number | null
}

export const ELECTION_COLUMNS = `e.id, e.title, e.notice, e.state, e.electorate_refs AS electorateRefs, e.notice_at AS noticeAt,
  e.nominations_open_at AS nominationsOpenAt, e.nominations_close_at AS nominationsCloseAt, e.voting_opens_at AS votingOpensAt,
  e.voting_closes_at AS votingClosesAt, e.meeting_at AS meetingAt, e.meeting_venue_id AS meetingVenueId, e.quorum_kind AS quorumKind,
  e.quorum_value AS quorumValue, e.receipts, e.results_audience AS resultsAudience, e.challenge_for_seconds AS challengeForSeconds,
  e.cancelled_reason AS cancelledReason, e.paper_entry_done_at AS paperEntryDoneAt, e.eligible_at_close AS eligibleAtClose`

type Raw = Omit<ElectionRow, 'electorateRefs' | 'receipts'> & { electorateRefs: string, receipts: number }
export function electionRow(r: Raw): ElectionRow {
  return { ...r, electorateRefs: JSON.parse(r.electorateRefs) as string[], receipts: !!r.receipts }
}

export async function findElection(id: string): Promise<ElectionRow | null> {
  const row = await first<Raw>(`SELECT ${ELECTION_COLUMNS} FROM elections_elections e WHERE e.id = ?`, id)
  return row ? electionRow(row) : null
}

export async function requireElection(id: string): Promise<ElectionRow> {
  const row = await findElection(id)
  if (!row) refuse('core.not-found', 'There is no such election.', { status: 404 })
  return row!
}

export async function listElections(): Promise<ElectionRow[]> {
  const rows = await all<Raw>(`SELECT ${ELECTION_COLUMNS} FROM elections_elections e ORDER BY e.voting_opens_at DESC, e.id DESC`)
  return rows.map(electionRow)
}

type Times = Pick<ElectionRow, 'nominationsOpenAt' | 'nominationsCloseAt' | 'votingOpensAt' | 'votingClosesAt' | 'meetingAt'>

/** E2: notice, nominations open and close, voting opens and closes, in that order, voting long enough. */
export async function checkTimes(t: Times): Promise<void> {
  const fields: Record<string, string> = {}
  if ((t.nominationsOpenAt === null) !== (t.nominationsCloseAt === null)) fields[t.nominationsOpenAt === null ? 'nominationsOpenAt' : 'nominationsCloseAt'] = 'Give both nomination times, or neither.'
  if (t.nominationsOpenAt !== null && t.nominationsCloseAt !== null) {
    if (t.nominationsCloseAt <= t.nominationsOpenAt) fields.nominationsCloseAt = 'After nominations open.'
    else if (t.votingOpensAt < t.nominationsCloseAt) fields.votingOpensAt = 'At or after nominations close.'
  }
  const shortest = await useSetting('elections.voting.shortest') as number
  if (t.votingClosesAt - t.votingOpensAt < shortest * SECOND) fields.votingClosesAt = 'Voting is open for less than the shortest the theatre allows.'
  if (t.meetingAt !== null && (t.meetingAt < t.votingOpensAt || t.meetingAt > t.votingClosesAt)) fields.meetingAt = 'While voting is open.'
  if (Object.keys(fields).length) refuse('elections.election.times', 'The timetable does not run forward.', { status: 422, fields })
}

function quorumOf(input: ElectionInput): { kind: ElectionInput['quorumKind'], value: number | null } {
  if (input.quorumKind === 'none') return { kind: 'none', value: null }
  if (!input.quorumValue) refuse('elections.election.quorum', 'Say what the quorum is.', { status: 422, fields: { quorumValue: 'Needed for this kind of quorum.' } })
  return { kind: input.quorumKind, value: input.quorumValue! }
}

function timesOf(input: ElectionInput): Times {
  return { nominationsOpenAt: input.nominationsOpenAt ?? null, nominationsCloseAt: input.nominationsCloseAt ?? null, votingOpensAt: input.votingOpensAt, votingClosesAt: input.votingClosesAt, meetingAt: input.meetingAt ?? null }
}

/** EL-02: a draft election. The electorate, receipts, audience and challenge window come from the settings. */
export async function createElection(unit: UnitView, actor: Actor, input: ElectionInput): Promise<string> {
  const times = timesOf(input)
  await checkTimes(times)
  const quorum = quorumOf(input)
  const [refs, receipts, audience, challenge] = await Promise.all([
    useSetting('elections.defaults.electorate') as Promise<string[]>, useSetting('elections.ballots.receipts') as Promise<boolean>,
    useSetting('elections.results.audience') as Promise<'members' | 'public'>, useSetting('elections.results.challenge-for') as Promise<number>,
  ])
  const electorate = input.electorateRefs ?? refs
  if (!electorate.length) refuse('elections.election.electorate', 'Say who may vote.', { status: 422, fields: { electorateRefs: 'At least one requirement.' } })
  const id = newId('ele')
  unit.add({
    sql: `INSERT INTO elections_elections (id, title, notice, state, electorate_refs, nominations_open_at, nominations_close_at, voting_opens_at, voting_closes_at,
            meeting_at, meeting_venue_id, quorum_kind, quorum_value, receipts, results_audience, challenge_for_seconds, created_by, created_at, updated_at)
          VALUES (?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    params: [id, input.title, input.notice ?? null, JSON.stringify(electorate), times.nominationsOpenAt, times.nominationsCloseAt, times.votingOpensAt, times.votingClosesAt,
      times.meetingAt, input.meetingVenueId ?? null, quorum.kind, quorum.value, (input.receipts ?? receipts) ? 1 : 0, input.resultsAudience ?? audience, challenge, actor.accountId, nowMs(), nowMs()],
  })
  unit.audit({ action: 'create', record: ['elections.election', id] })
  return id
}

/** E5: a draft changes freely; a scheduled election changes before its first stage begins, logged. */
export async function updateElection(unit: UnitView, election: ElectionRow, input: ElectionInput): Promise<void> {
  if (election.state !== 'draft' && election.state !== 'scheduled')
    refuse('elections.election.started', 'This election has begun, so its details are fixed.', { status: 409 })
  const times = timesOf(input)
  await checkTimes(times)
  const quorum = quorumOf(input)
  unit.add({
    sql: `UPDATE elections_elections SET title = ?2, notice = ?3, electorate_refs = coalesce(?4, electorate_refs), nominations_open_at = ?5, nominations_close_at = ?6,
            voting_opens_at = ?7, voting_closes_at = ?8, meeting_at = ?9, meeting_venue_id = ?10, quorum_kind = ?11, quorum_value = ?12,
            results_audience = coalesce(?13, results_audience), receipts = coalesce(?14, receipts), updated_at = ?15
          WHERE id = ?1 AND state IN ('draft', 'scheduled')`,
    params: [election.id, input.title, input.notice ?? null, input.electorateRefs ? JSON.stringify(input.electorateRefs) : null, times.nominationsOpenAt, times.nominationsCloseAt,
      times.votingOpensAt, times.votingClosesAt, times.meetingAt, input.meetingVenueId ?? null, quorum.kind, quorum.value, input.resultsAudience ?? null,
      input.receipts === undefined ? null : input.receipts ? 1 : 0, nowMs()],
  }).expect(1, { code: 'elections.election.started', reason: 'This election has begun, so its details are fixed.' })
  if (election.state === 'scheduled') logEntry(unit, election.id, 'changed', { role: 'returning-officer' })
  unit.audit({ action: 'update', record: ['elections.election', election.id] })
}

export const cancelInput = z.object({ reason: z.string().trim().min(1).max(LIMITS.reason) })

/** Part 3: any election not yet final may be cancelled with a reason; its ballots go with it. */
export function cancelElection(unit: UnitView, election: ElectionRow, reason: string): void {
  if (election.state === 'final' || election.state === 'cancelled') refuse('elections.election.finished', 'This election is already over.', { status: 409 })
  unit.add({
    sql: 'UPDATE elections_elections SET state = \'cancelled\', cancelled_reason = ?2, updated_at = ?3 WHERE id = ?1 AND state NOT IN (\'final\', \'cancelled\')',
    params: [election.id, reason, nowMs()],
  }).expect(1, { code: 'elections.election.finished', reason: 'This election is already over.' })
  unit.add({ sql: 'DELETE FROM elections_ballots WHERE election_id = ?', params: [election.id] })
  logEntry(unit, election.id, 'cancelled', { role: 'returning-officer' })
  unit.announce('elections.election.cancelled', { electionId: election.id }, { record: ['elections.election', election.id] })
  unit.audit({ action: 'update', record: ['elections.election', election.id], detail: { state: 'cancelled' } })
}
