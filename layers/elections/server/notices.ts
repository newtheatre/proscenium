// EL-22 (part 5): a notice to a whole electorate goes through the job elections.send-notices, a page
// at a time and worked out when it runs, so nobody sees the list; a notice to one person goes in its unit.
import { all, dayInWords, nowMs, theatreTimeZone, useSetting } from '#kit'
import type { UnitView } from '#kit'
import { localDateOf, localParts } from '#kit/clock'
import { canonicalAccount, notify } from '#modules/core'
import type { ElectionState } from '../shared/elections'
import { findElection } from './elections'
import type { ElectionRow } from './elections'
import { entitledAccounts } from './entitled'
import { queueNotice } from './notice-kinds'
import type { BulkNotice, NoticePage } from './notice-kinds'

const PAGE = 100 // not-policy: a bound on one run; the next page is its own job
const SECOND = 1000 // not-policy: milliseconds in a second
const LONGEST_WAIT = 43_200 // not-policy: the longest delay a queue accepts, in seconds
const pad = (n: number) => String(n).padStart(2, '0')

/** An instant as the theatre says it: "Tuesday 1 December 2026 at 18:00". */
export async function whenInWords(at: number): Promise<string> {
  const zone = await theatreTimeZone()
  const p = localParts(at, zone)
  return `${dayInWords(localDateOf(at, zone))} at ${pad(p.hour)}:${pad(p.minute)}`
}

/** The states in which each notice is still worth sending when its job runs. */
const STILL: Record<BulkNotice, ElectionState[]> = {
  'notice': ['scheduled', 'nominations', 'candidates', 'voting'],
  'nominations-open': ['nominations'],
  'voting-open': ['voting'],
  'voting-reminder': ['voting'],
  'results-declared': ['declared', 'final'],
  'cancelled': ['cancelled'],
}

const closes = async (e: ElectionRow) => ({ closes: await whenInWords(e.votingClosesAt) })
const EXTRA: Record<BulkNotice, (e: ElectionRow) => Promise<Record<string, string>>> = {
  'notice': async e => ({ opens: await whenInWords(e.votingOpensAt), ...await closes(e) }),
  'nominations-open': async e => ({ closes: await whenInWords(e.nominationsCloseAt ?? e.votingOpensAt) }),
  'voting-open': closes,
  'voting-reminder': closes,
  'results-declared': async () => ({}),
  'cancelled': async e => ({ reason: e.cancelledReason ?? '' }),
}

/** Seconds until the reminder is due, or null when there is none: switched off, or due before voting opens. */
async function reminderWait(election: ElectionRow): Promise<number | null> {
  const before = await useSetting('elections.reminders.before-close') as number
  const due = election.votingClosesAt - before * SECOND
  if (!before || due <= election.votingOpensAt) return null
  return Math.max(0, Math.ceil((due - nowMs()) / SECOND))
}

/** Queued as voting opens, to run when the reminder is due; it waits again if voting was extended. */
export async function queueReminder(unit: UnitView, election: ElectionRow): Promise<void> {
  const wait = await reminderWait(election)
  if (wait !== null) queueNotice(unit, election.id, 'voting-reminder', { delay: Math.min(wait, LONGEST_WAIT) })
}

async function accounts(sql: string, electionId: string): Promise<string[]> {
  const rows = await all<{ accountId: string }>(sql, electionId)
  return Promise.all(rows.map(r => canonicalAccount(r.accountId)))
}

/** Those entitled now; less those who have voted for a reminder; with the candidates for the end of an election. */
async function recipients(election: ElectionRow, kind: BulkNotice): Promise<string[]> {
  const to = await entitledAccounts(election)
  if (kind === 'voting-reminder') {
    for (const id of await accounts('SELECT account_id AS accountId FROM elections_register WHERE election_id = ? AND voted = 1', election.id)) to.delete(id)
  }
  if (kind === 'results-declared' || kind === 'cancelled') {
    for (const id of await accounts(`SELECT n.account_id AS accountId FROM elections_nominations n JOIN elections_contests c ON c.id = n.contest_id
      WHERE c.election_id = ? AND n.state IN ('submitted', 'valid', 'rejected')`, election.id)) to.add(id)
  }
  return [...to].sort()
}

/** One page of a notice; the next page, or a reminder not yet due, is queued again. */
export async function sendNotices(unit: UnitView, page: NoticePage): Promise<void> {
  const election = await findElection(page.electionId)
  if (!election || !STILL[page.kind].includes(election.state)) return
  if (page.kind === 'voting-reminder') {
    const wait = await reminderWait(election)
    if (wait === null) return
    if (wait > 0) return queueNotice(unit, election.id, page.kind, { delay: Math.min(wait, LONGEST_WAIT) })
  }
  const to = (await recipients(election, page.kind)).filter(id => page.after === null || id > page.after).slice(0, PAGE)
  if (!to.length) return
  const variables = { id: election.id, title: election.title, ...await EXTRA[page.kind](election) }
  await notify(unit, `elections.${page.kind}`, { to, variables, dedupeKey: `${page.kind}:${election.id}`, subject: ['elections.election', election.id] })
  if (to.length === PAGE) queueNotice(unit, election.id, page.kind, { after: to.at(-1) })
}

/** N5: the nominee hears the decision, and the reason for a rejection, at once. */
export async function noticeDecided(unit: UnitView, election: ElectionRow, nomination: { accountId: string, contestId: string }, reason: string | null): Promise<void> {
  const contest = (await all<{ title: string }>('SELECT title FROM elections_contests WHERE id = ?', nomination.contestId))[0]?.title ?? election.title
  const variables = { id: election.id, title: election.title, contest, ...reason === null ? {} : { reason } }
  await notify(unit, `elections.nomination-${reason === null ? 'valid' : 'rejected'}`, { to: nomination.accountId, variables, subject: ['elections.election', election.id] })
}

/** B3: a confirmation that the vote was cast, with no choices and no receipt code. */
export async function noticeCast(unit: UnitView, election: ElectionRow, accountId: string): Promise<void> {
  await notify(unit, 'elections.cast', { to: accountId, variables: { id: election.id, title: election.title }, dedupeKey: `cast:${election.id}`, subject: ['elections.election', election.id] })
}
