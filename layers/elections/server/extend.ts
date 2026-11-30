// EL-23 (rule E7): voting extended while open, never shortened, never past the meeting. The log keeps
// the two times; the reason goes only in the notice to those entitled now.
import { dayInWords, nowMs, refuse, theatreTimeZone } from '#kit'
import type { UnitView } from '#kit'
import { localDateOf, localParts } from '#kit/clock'
import { notify } from '#modules/core'
import type { ElectionRow } from './elections'
import { entitledAccounts } from './entitled'
import type { ExtendInput } from './input'
import { logEntry } from './log'

const pad = (n: number) => String(n).padStart(2, '0')

async function inWords(at: number): Promise<string> {
  const zone = await theatreTimeZone()
  const p = localParts(at, zone)
  return `${dayInWords(localDateOf(at, zone))} at ${pad(p.hour)}:${pad(p.minute)}`
}

function check(election: ElectionRow, closesAt: number): void {
  if (election.state !== 'voting' || election.votingClosesAt <= nowMs()) refuse('elections.voting.not-open', 'Voting can only be extended while it is open.', { status: 409 })
  if (closesAt <= election.votingClosesAt) refuse('elections.voting.not-later', 'An extension must close voting later than it closes now.', { status: 422, fields: { votingClosesAt: 'Later than the current close.' } })
  if (election.meetingAt !== null && closesAt > election.meetingAt)
    refuse('elections.voting.past-meeting', 'Voting closes at the general meeting, so it cannot be extended past it.', { status: 409, remedy: 'Take any further votes on paper at the meeting.' })
}

export async function extendVoting(unit: UnitView, election: ElectionRow, input: ExtendInput): Promise<void> {
  check(election, input.votingClosesAt)
  unit.add({
    sql: 'UPDATE elections_elections SET voting_closes_at = ?3, updated_at = ?4 WHERE id = ?1 AND state = \'voting\' AND voting_closes_at = ?2 AND voting_closes_at > ?4',
    params: [election.id, election.votingClosesAt, input.votingClosesAt, nowMs()],
  }).expect(1, { code: 'elections.voting.not-open', reason: 'Voting closed, or was extended, while you were deciding.' })
  logEntry(unit, election.id, 'voting-extended', { figures: { from: election.votingClosesAt, to: input.votingClosesAt }, role: 'returning-officer' })
  unit.audit({ action: 'update', record: ['elections.election', election.id], detail: { votingClosesAt: input.votingClosesAt } })
  const to = [...await entitledAccounts(election)]
  if (to.length) await notify(unit, 'elections.voting-extended', { to, variables: { id: election.id, title: election.title, closes: await inWords(input.votingClosesAt), reason: input.reason }, dedupeKey: `voting-extended:${election.id}:${input.votingClosesAt}`, subject: ['elections.election', election.id] })
}
