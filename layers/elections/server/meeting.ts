// The meeting desk (EL-27; rules B8, R4): a teller finds one person, sees their standing checked live,
// and marks them voted in person before handing over a paper. Only counts are shown otherwise.
import { all, first, newId, nowMs, refuse } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import type { UnitView } from '#kit'
import { accountLabel, canonicalAccount } from '#modules/core'
import { contestsOf } from './contests'
import type { ElectionRow } from './elections'
import { meetsElectorate } from './electorate'
import { entitledAccounts } from './entitled'
import { paperOf, requireOpen } from './voting'

export type Standing = { standing: 'may-vote' } | { standing: 'voted', channel: 'online' | 'in-person' } | { standing: 'not-entitled', reason: string }

/** One person's standing at the desk: voted (and how), entitled now, or not and why. */
export async function standingAt(election: ElectionRow, accountId: string): Promise<Standing> {
  const voted = await first<{ channel: 'online' | 'in-person' }>(`SELECT channel FROM elections_register WHERE election_id = ?2 AND voted = 1
    AND account_id IN (${accountScopeSql('?1')}) LIMIT 1`, accountId, election.id)
  if (voted) return { standing: 'voted', channel: voted.channel }
  const met = await meetsElectorate(accountId, election)
  return met.met ? { standing: 'may-vote' } : { standing: 'not-entitled', reason: met.reason! }
}

export async function personAtDesk(election: ElectionRow, accountId: string) {
  const id = await canonicalAccount(accountId)
  if (!await first('SELECT 1 AS x FROM core_accounts WHERE id = ?', id)) refuse('core.not-found', 'There is no such person.', { status: 404 })
  return { accountId: id, name: await accountLabel(id), ...await standingAt(election, id) }
}

/** B8: the B1 guard with the in-person channel, so someone who voted online is refused. */
export async function handOver(unit: UnitView, election: ElectionRow, accountId: string): Promise<void> {
  requireOpen(election)
  const id = await canonicalAccount(accountId)
  const now = await standingAt(election, id)
  if (now.standing === 'voted') refuse('elections.already-voted', 'They have already voted in this election.', { status: 409 })
  if (now.standing === 'not-entitled') refuse('elections.not-entitled', now.reason, { status: 403 })
  unit.add({
    sql: `INSERT INTO elections_register (id, election_id, account_id, voted, channel)
          SELECT ?1, ?2, ?3, 1, 'in-person'
           WHERE NOT EXISTS (SELECT 1 FROM elections_register WHERE election_id = ?2 AND account_id IN (${accountScopeSql('?3')}) AND (voted = 1 OR removed = 1))
             AND EXISTS (SELECT 1 FROM elections_elections WHERE id = ?2 AND state = 'voting' AND voting_closes_at > ?4)
          ON CONFLICT (election_id, account_id) DO UPDATE SET voted = 1, channel = 'in-person' WHERE voted = 0 AND removed = 0`,
    params: [newId('elv', { random: true }), election.id, id, nowMs()],
  }).expect(1, { code: 'elections.already-voted', reason: 'They have already voted in this election.' })
  unit.audit({ action: 'update', record: ['elections.election', election.id], detail: { voted: true, channel: 'in-person' } })
}

/** Screen 15: turnout so far, and each contest with the papers entered or the latest show of hands. */
export async function deskView(election: ElectionRow) {
  const [channels, contests, paper, entered, tallies] = await Promise.all([
    all<{ channel: string, n: number }>('SELECT channel, count(*) AS n FROM elections_register WHERE election_id = ? AND voted = 1 GROUP BY channel', election.id),
    contestsOf(election.id),
    paperOf(election),
    all<{ contestId: string, n: number }>('SELECT contest_id AS contestId, count(*) AS n FROM elections_ballots WHERE election_id = ? AND source = \'paper\' GROUP BY contest_id', election.id),
    all<{ contestId: string, for: number, against: number, abstain: number }>(`SELECT t.contest_id AS contestId, t."for", t.against, t.abstain FROM elections_tallies t
      JOIN elections_contests c ON c.id = t.contest_id WHERE c.election_id = ? AND NOT EXISTS (SELECT 1 FROM elections_tallies l WHERE l.contest_id = t.contest_id
        AND (l.created_at > t.created_at OR (l.created_at = t.created_at AND l.id > t.id)))`, election.id),
  ])
  const inPerson = channels.find(c => c.channel === 'in-person')?.n ?? 0
  const voted = channels.reduce((sum, c) => sum + c.n, 0)
  const entitled = election.state === 'voting' ? (await entitledAccounts(election)).size : election.eligibleAtClose
  return {
    election: { id: election.id, title: election.title, state: election.state, votingClosesAt: election.votingClosesAt, meetingAt: election.meetingAt, paperEntryDoneAt: election.paperEntryDoneAt },
    turnout: { voted, inPerson, entitled },
    contests: contests.map((c) => {
      const tally = tallies.find(t => t.contestId === c.id)
      return {
        id: c.id, title: c.title, kind: c.kind, voting: c.voting,
        papersEntered: entered.find(e => e.contestId === c.id)?.n ?? 0,
        tally: tally ? { for: tally.for, against: tally.against, abstain: tally.abstain } : null,
        paper: paper.find(p => p.contestId === c.id) ?? null,
      }
    }),
  }
}
