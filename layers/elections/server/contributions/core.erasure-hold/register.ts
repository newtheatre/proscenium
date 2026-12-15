// EL-31: an erasure waits while its person is on the register of an election not yet final, so
// turnout cannot change under a count (part 2, "Merge and erasure").
import { first } from '#kit'
import { accountScopeSql } from '#kit/accounts'

export default {
  async holds(accountId: string) {
    const on = await first(`SELECT 1 AS x FROM elections_register r JOIN elections_elections e ON e.id = r.election_id
      WHERE r.account_id IN (${accountScopeSql('?1')}) AND e.state IN ('voting', 'closed', 'declared') LIMIT 1`, accountId)
    return on ? ['elections.on-register'] : []
  },
} satisfies { holds: (accountId: string) => Promise<string[]> }
