// Sample set elections.meeting (EL-27 to EL-29): a general meeting under way, voting open, the trainee
// its teller, five practice people let in to vote (one already voted online), a motion on the paper and one by show of hands.
import { definePracticeSample, newId, wordsFrom } from '#kit'
import { contests, elections, officials, register } from '../../db/schema'
import en from '../../../i18n/en-GB.json'

const t = wordsFrom(en)
const HOUR = 3_600_000 // not-policy: an hour in milliseconds
const TIMES = { noticed: 720 * HOUR, opened: 24 * HOUR, closes: 3 * HOUR } // not-policy: a practice meeting's made-up timetable
const PEOPLE = ['person1', 'person2', 'person3', 'person4', 'person5'] // not-policy: core.people's named practice people
const CHALLENGE = 48 * 3600 // not-policy: a practice election's challenge window, never reached

export default definePracticeSample({
  after: ['core.people'],
  seed(unit, { accountId, staffId, startedAt, results }) {
    const id = newId('ele')
    unit.insertSet(elections, [{
      id, title: t('elections.practice.election'), state: 'voting', electorateRefs: ['fact:membership.voter'], noticeAt: startedAt - TIMES.noticed,
      votingOpensAt: startedAt - TIMES.opened, votingClosesAt: startedAt + TIMES.closes, meetingAt: startedAt, quorumKind: 'none', receipts: false,
      resultsAudience: 'members', challengeForSeconds: CHALLENGE, createdBy: staffId,
    }])
    unit.insertSet(contests, [
      { electionId: id, kind: 'motion', title: t('elections.practice.motion'), motionText: t('elections.practice.motion-text'), method: 'motion', threshold: 'majority', voting: 'ballot', sort: 1 },
      { electionId: id, kind: 'motion', title: t('elections.practice.hands'), motionText: t('elections.practice.hands-text'), method: 'motion', threshold: 'majority', voting: 'show-of-hands', sort: 2 },
    ])
    unit.insertSet(officials, [{ electionId: id, accountId, role: 'teller', appointedBy: staffId }])
    const voters = PEOPLE.map(key => results[key]).filter((p): p is string => !!p)
    unit.insertSet(register, voters.map((voter, i) => ({ electionId: id, accountId: voter, addedBy: staffId, voted: i === voters.length - 1, channel: i === voters.length - 1 ? 'online' as const : null })))
    return { meeting: id }
  },
})
