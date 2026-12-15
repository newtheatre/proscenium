// EL-34 (screen 11, home cards): what is open to a person and where they have voted, never how; and
// for officials, what waits on them. Every read goes through the account's scope.
import { all, first } from '#kit'
import type { Actor } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { canonicalAccount } from '#modules/core'
import { ELECTION_COLUMNS, electionRow } from './elections'
import type { ElectionRow } from './elections'
import { meetsElectorate } from './electorate'
import { openRequestsFor } from './supporters'

export interface OpenElection { id: string, title: string, state: 'nominations' | 'voting', closesAt: number, voted: boolean }
export interface VotedIn { id: string, title: string, state: string, votingClosesAt: number, channel: 'online' | 'in-person' | null }

const OFFICER_ROLES = '\'returning-officer\', \'deputy\'' // not-policy: the roles that run an election's stages

/** Elections taking nominations or votes now that the person is entitled to vote in, with whether they have voted. */
export async function openElectionsFor(accountId: string): Promise<OpenElection[]> {
  const live = await canonicalAccount(accountId)
  const rows = await all<Parameters<typeof electionRow>[0] & { voted: number }>(`SELECT ${ELECTION_COLUMNS},
      EXISTS (SELECT 1 FROM elections_register g WHERE g.election_id = e.id AND g.voted = 1 AND g.account_id IN (${accountScopeSql('?1')})) AS voted
    FROM elections_elections e WHERE e.state IN ('nominations', 'voting') ORDER BY e.voting_closes_at, e.id`, live)
  const open: OpenElection[] = []
  for (const row of rows) {
    const election: ElectionRow = electionRow(row)
    if (!(await meetsElectorate(live, election)).met) continue
    const closesAt = election.state === 'voting' ? election.votingClosesAt : election.nominationsCloseAt ?? election.votingOpensAt
    open.push({ id: election.id, title: election.title, state: election.state as OpenElection['state'], closesAt, voted: !!row.voted })
  }
  return open
}

/** The elections the person has voted in, newest first: which, and how the paper came, never the choices. */
export async function votedIn(accountId: string): Promise<VotedIn[]> {
  return all<VotedIn>(`SELECT e.id, e.title, e.state, e.voting_closes_at AS votingClosesAt, g.channel FROM elections_register g
    JOIN elections_elections e ON e.id = g.election_id WHERE g.voted = 1 AND g.account_id IN (${accountScopeSql('?1')})
    ORDER BY e.voting_closes_at DESC, e.id`, accountId)
}

/** How many of the open elections the person could vote in now and has not. */
export async function waitingVotes(actor: Actor): Promise<number> {
  if (actor.kind !== 'person' || !actor.accountId) return 0
  return (await openElectionsFor(actor.accountId)).filter(e => e.state === 'voting' && !e.voted).length
}

/** Nominations waiting for the person to accept, and requests to support someone, while nominations are open. */
export async function answersWaiting(actor: Actor): Promise<number> {
  if (actor.kind !== 'person' || !actor.accountId) return 0
  const [row, requests] = await Promise.all([
    first<{ n: number }>(`SELECT count(*) AS n FROM elections_nominations n JOIN elections_contests c ON c.id = n.contest_id
      JOIN elections_elections e ON e.id = c.election_id WHERE n.state = 'awaiting-acceptance' AND e.state = 'nominations'
      AND n.account_id IN (${accountScopeSql('?1')})`, actor.accountId),
    openRequestsFor(actor.accountId),
  ])
  return (row?.n ?? 0) + requests.length
}

async function officerCount(actor: Actor, sql: string): Promise<number> {
  if (actor.kind !== 'person' || !actor.accountId) return 0
  const row = await first<{ n: number }>(`${sql} AND e.id IN (SELECT o.election_id FROM elections_officials o WHERE o.ended_at IS NULL
    AND o.role IN (${OFFICER_ROLES}) AND o.account_id IN (${accountScopeSql('?1')}))`, actor.accountId)
  return row?.n ?? 0
}

/** Submitted nominations waiting for a decision in elections the person runs. */
export function nominationsWaiting(actor: Actor): Promise<number> {
  return officerCount(actor, `SELECT count(*) AS n FROM elections_nominations n JOIN elections_contests c ON c.id = n.contest_id
    JOIN elections_elections e ON e.id = c.election_id WHERE n.state = 'submitted' AND e.state IN ('nominations', 'candidates')`)
}

/** Contests in elections the person runs whose count waits for a lot (C5). */
export function tiesWaiting(actor: Actor): Promise<number> {
  return officerCount(actor, `SELECT count(*) AS n FROM elections_contests c JOIN elections_elections e ON e.id = c.election_id
    WHERE c.tie_waiting_at IS NOT NULL AND c.withdrawn_at IS NULL AND e.state IN ('closed', 'declared')`)
}

/** Elections the person runs that have closed and wait for their results to be declared. */
export function readyToDeclare(actor: Actor): Promise<number> {
  return officerCount(actor, 'SELECT count(*) AS n FROM elections_elections e WHERE e.state = \'closed\'')
}
