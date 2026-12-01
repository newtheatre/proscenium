// How many training records the person asking has ever held: My account shows Training only to them (TR-07).
import { first, type Actor } from '#kit'
import { accountScopeSql } from '#kit/accounts'

export default {
  async value(actor: Actor) {
    if (!actor.accountId) return 0
    return (await first<{ n: number }>(`SELECT count(*) AS n FROM training_records WHERE account_id IN (${accountScopeSql('?1')})`, actor.accountId))!.n
  },
}
