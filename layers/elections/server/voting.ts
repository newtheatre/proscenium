// The ballot paper and casting it (EL-07, EL-08, EL-18; part 3, R1, R2, B1 to B7). Eligibility is
// judged live, twice; the register tick and every ballot commit together, with no time and no event.
import { z } from 'zod'
import { all, first, newId, nowMs, refuse, useSetting } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import type { Actor, UnitView } from '#kit'
import { canonicalAccount } from '#modules/core'
import { LIMITS } from '../shared/elections'
import { contestsOf } from './contests'
import type { ElectionRow } from './elections'
import { meetsElectorate } from './electorate'
import { sha256Hex } from './hash'
import { ANSWERS, invalidChoices, RON } from './methods'
import type { PaperContest } from './methods'
import { unopposed } from './results'
import { noticeCast } from './notices'

export const castInput = z.object({
  ballots: z.array(z.object({
    contestId: z.string().min(1),
    choices: z.array(z.string().min(1).max(LIMITS.ref)).max(LIMITS.seats + 1),
  })).max(LIMITS.contests),
})

export interface PaperEntry extends PaperContest {
  contestId: string
  kind: 'seats' | 'motion'
  title: string
  motionText: string | null
  candidates: { id: string, ballotName: string, withdrawn: boolean }[]
}

export function shuffled<T>(items: T[]): T[] {
  const out = [...items]
  const draws = crypto.getRandomValues(new Uint32Array(out.length))
  for (let i = out.length - 1; i > 0; i--) {
    const j = draws[i]! % (i + 1)
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

/** EL-18: every contest decided by ballot and not returned unopposed (E6), its candidates and the choices it takes. N7: one who withdrew once voting opened stays, marked. */
export async function paperOf(election: ElectionRow): Promise<PaperEntry[]> {
  const [contests, nominees, shuffle] = await Promise.all([
    contestsOf(election.id),
    all<{ id: string, contestId: string, ballotName: string, withdrawn: number }>(`SELECT n.id, n.contest_id AS contestId, n.ballot_name AS ballotName, n.state = 'withdrawn' AS withdrawn
      FROM elections_nominations n JOIN elections_contests c ON c.id = n.contest_id
      WHERE c.election_id = ?1 AND (n.state = 'valid' OR (n.state = 'withdrawn' AND n.withdrawn_at >= ?2)) ORDER BY n.ballot_name, n.id`, election.id, election.votingOpensAt),
    useSetting('elections.ballots.shuffle-candidates') as Promise<boolean>,
  ])
  const returned = await Promise.all(contests.map(c => unopposed(c)))
  return contests.filter((c, i) => c.voting === 'ballot' && !returned[i]).map((c) => {
    const listed = nominees.filter(n => n.contestId === c.id).map(({ id, ballotName, withdrawn }) => ({ id, ballotName, withdrawn: !!withdrawn }))
    const candidates = shuffle ? shuffled(listed) : listed
    const options = c.kind === 'motion' ? [...ANSWERS] : [...candidates.map(n => n.id), ...(c.includeRon ? [RON] : [])]
    return { contestId: c.id, kind: c.kind, title: c.title, motionText: c.motionText, method: c.method, seats: c.seats, options, candidates }
  })
}

export function requireOpen(election: ElectionRow): void {
  const now = nowMs()
  if (election.state !== 'voting' || now < election.votingOpensAt || now >= election.votingClosesAt)
    refuse('elections.voting.closed', 'Voting is not open.', { status: 409 })
}

export async function hasVoted(accountId: string, electionId: string): Promise<boolean> {
  return !!await first(`SELECT 1 AS x FROM elections_register WHERE election_id = ?2 AND voted = 1 AND account_id IN (${accountScopeSql('?1')}) LIMIT 1`, accountId, electionId)
}

/** R2: open, entitled now and not yet voted; an unavailable source refuses with its reason. */
async function requireVoter(actor: Actor, election: ElectionRow): Promise<string> {
  requireOpen(election)
  const accountId = await canonicalAccount(actor.accountId!)
  if (await hasVoted(accountId, election.id)) refuse('elections.already-voted', 'You have already voted in this election.', { status: 409 })
  const standing = await meetsElectorate(accountId, election)
  if (!standing.met) refuse('elections.not-entitled', standing.reason!, { status: 403 })
  return accountId
}

/** Screen 6: the paper for someone who may vote now. */
export async function paperFor(actor: Actor, election: ElectionRow): Promise<{ contests: PaperEntry[], receipts: boolean }> {
  await requireVoter(actor, election)
  return { contests: await paperOf(election), receipts: election.receipts }
}

const RECEIPT_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const RECEIPT_GROUPS = 4 // not-policy: the receipt code's shape, four groups of four
const RECEIPT_GROUP = 4 // not-policy: the receipt code's shape

function receiptCode(): string {
  const draws = crypto.getRandomValues(new Uint8Array(RECEIPT_GROUPS * RECEIPT_GROUP))
  const chars = [...draws].map(d => RECEIPT_ALPHABET[d % RECEIPT_ALPHABET.length])
  return Array.from({ length: RECEIPT_GROUPS }, (_, g) => chars.slice(g * RECEIPT_GROUP, (g + 1) * RECEIPT_GROUP).join('')).join('-')
}

/** The stored form of a receipt code: a hash of its letters, however it was typed. */
export async function receiptHash(code: string): Promise<string> {
  const plain = code.toUpperCase().replace(/[^A-Z\d]/g, '')
  return sha256Hex(`elections-receipt:${plain}`)
}

/** B4: every ballot names a contest on the paper once and passes its method's check; else the paper is refused whole. */
async function checkPaper(paper: PaperEntry[], ballots: z.infer<typeof castInput>['ballots']): Promise<Map<string, string[]>> {
  const fields: Record<string, string> = {}
  const chosen = new Map<string, string[]>()
  for (const ballot of ballots) {
    const contest = paper.find(c => c.contestId === ballot.contestId)
    const wrong = !contest ? 'This contest is not on the paper.' : chosen.has(ballot.contestId) ? 'This contest is on the paper once.' : await invalidChoices(ballot.choices, contest)
    if (wrong) fields[ballot.contestId] = wrong
    chosen.set(ballot.contestId, ballot.choices)
  }
  if (Object.keys(fields).length) refuse('elections.paper.invalid', 'Something on the paper needs looking at again.', { status: 422, fields })
  return chosen
}

/**
 * EL-08, B1 to B3: the register tick first, guarded so a second paper from any device writes
 * nothing, then one ballot per contest, blank where skipped. The receipt code is shown once.
 */
export async function cast(unit: UnitView, actor: Actor, election: ElectionRow, input: z.infer<typeof castInput>): Promise<{ receipt: string | null }> {
  const accountId = await requireVoter(actor, election)
  const paper = await paperOf(election)
  const chosen = await checkPaper(paper, input.ballots)
  const receipt = election.receipts ? receiptCode() : null
  const hash = receipt ? await receiptHash(receipt) : null
  unit.add({
    sql: `INSERT INTO elections_register (id, election_id, account_id, voted, channel)
          SELECT ?1, ?2, ?3, 1, 'online'
           WHERE NOT EXISTS (SELECT 1 FROM elections_register WHERE election_id = ?2 AND account_id IN (${accountScopeSql('?3')}) AND (voted = 1 OR removed = 1))
             AND EXISTS (SELECT 1 FROM elections_elections WHERE id = ?2 AND state = 'voting' AND voting_closes_at > ?4)
          ON CONFLICT (election_id, account_id) DO UPDATE SET voted = 1, channel = 'online' WHERE voted = 0 AND removed = 0`,
    params: [newId('elv', { random: true }), election.id, accountId, nowMs()],
  }).expect(1, { code: 'elections.already-voted', reason: 'You have already voted in this election.' })
  for (const contest of paper) {
    unit.add({
      sql: 'INSERT INTO elections_ballots (id, election_id, contest_id, choices, source, receipt_hash) VALUES (?, ?, ?, ?, \'online\', ?)',
      params: [newId('elb', { random: true }), election.id, contest.contestId, JSON.stringify(chosen.get(contest.contestId) ?? []), hash],
    })
  }
  unit.audit({ action: 'update', record: ['elections.election', election.id], detail: { voted: true } })
  await noticeCast(unit, election, accountId)
  return { receipt }
}

/** EL-21: which contests of which election hold a receipt; never the choices. */
export async function checkReceipt(code: string): Promise<{ election: string, contests: string[] } | null> {
  const rows = await all<{ election: string, contest: string }>(`SELECT e.title AS election, c.title AS contest FROM elections_ballots b
    JOIN elections_contests c ON c.id = b.contest_id JOIN elections_elections e ON e.id = b.election_id
    WHERE b.receipt_hash = ? ORDER BY c.sort_order, c.id`, await receiptHash(code))
  return rows.length ? { election: rows[0]!.election, contests: rows.map(r => r.contest) } : null
}

const VOTED_STATES = ['voting', 'closed', 'declared', 'final']

/** Screen 12: papers cast in each of these elections once voting has opened, with the entitled at close; no live count. */
export async function listTurnout(elections: ElectionRow[]): Promise<Map<string, { voted: number, entitled: number | null }>> {
  const opened = elections.filter(e => VOTED_STATES.includes(e.state))
  if (!opened.length) return new Map()
  const counts = new Map((await all<{ id: string, n: number }>('SELECT election_id AS id, count(*) AS n FROM elections_register WHERE voted = 1 GROUP BY election_id')).map(r => [r.id, r.n]))
  return new Map(opened.map(e => [e.id, { voted: counts.get(e.id) ?? 0, entitled: e.eligibleAtClose }]))
}

/** R4, R5: how many have voted, and how many are entitled now (while open) or were at close. */
export async function turnoutOf(election: ElectionRow, entitledNow: () => Promise<number>): Promise<{ voted: number, entitled: number | null, at: 'now' | 'close' | null }> {
  const voted = (await first<{ n: number }>('SELECT count(*) AS n FROM elections_register WHERE election_id = ? AND voted = 1', election.id))?.n ?? 0
  if (election.eligibleAtClose !== null) return { voted, entitled: election.eligibleAtClose, at: 'close' }
  if (election.state === 'voting') return { voted, entitled: await entitledNow(), at: 'now' }
  return { voted, entitled: null, at: null }
}
