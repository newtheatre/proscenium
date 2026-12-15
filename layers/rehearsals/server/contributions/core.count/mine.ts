// How many published calls still to come the person asking is called to: the members' menu shows My rehearsals once there is one.
import { first, nowMs, type Actor } from '#kit'
import { accountScopeSql } from '#kit/accounts'

export default {
  async value(actor: Actor) {
    if (actor.kind !== 'person' || !actor.accountId) return 0
    return (await first<{ n: number }>(`SELECT count(*) AS n FROM rehearsals_call_people p JOIN rehearsals_calls c ON c.id = p.call_id
      WHERE p.account_id IN (${accountScopeSql('?1')}) AND c.state = 'published' AND c.ends_at > ?2`, actor.accountId, nowMs()))?.n ?? 0 // not-policy: numbered parameters
  },
}
