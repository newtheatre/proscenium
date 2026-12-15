// elections.candidate (part 6): a valid nomination in the election in hand. Maps to nothing by default.
import { all, defineFact, first } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { canonicalAccount } from '#modules/core'
import { electionOf } from '../election-of'

const VALID = 'FROM elections_nominations n JOIN elections_contests c ON c.id = n.contest_id WHERE n.state = \'valid\' AND c.withdrawn_at IS NULL AND (?2 IS NULL OR c.election_id = ?2)'

export default defineFact(async (actor, record) => {
  if (actor.kind !== 'person' || !actor.accountId) return false
  const election = await electionOf(record)
  if (election === null) return false
  return !!await first(`SELECT 1 AS x ${VALID} AND n.account_id IN (${accountScopeSql('?1')}) LIMIT 1`, actor.accountId, election ?? null)
}, {
  holders: async (record) => {
    const election = await electionOf(record)
    if (election === null) return []
    const rows = await all<{ id: string }>(`SELECT DISTINCT n.account_id AS id ${VALID.replaceAll('?2', '?1')}`, election ?? null)
    return [...new Set(await Promise.all(rows.map(r => canonicalAccount(r.id))))]
  },
})
