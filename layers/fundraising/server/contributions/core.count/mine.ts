// How many gifts and declarations the person asking has: My account shows Your giving only to a donor.
import { first, type Actor } from '#kit'
import { accountScopeSql } from '#kit/accounts'

export default {
  async value(actor: Actor) {
    if (actor.kind !== 'person' || !actor.accountId) return 0
    const n = await first<{ n: number }>(
      `SELECT (SELECT count(*) FROM fundraising_donations WHERE state IN ('received', 'refunded') AND account_id IN (${accountScopeSql('?1')}))
        + (SELECT count(*) FROM fundraising_declarations WHERE account_id IN (${accountScopeSql('?1')})) AS n`, actor.accountId)
    return n?.n ?? 0
  },
}
