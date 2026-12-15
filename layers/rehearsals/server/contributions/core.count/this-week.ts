// M4: how many published calls the person asking is called to in the next seven days, by their own
// time. The members' home shows "Your rehearsals this week" while there is one.
import { first, nowMs, type Actor } from '#kit'
import { accountScopeSql } from '#kit/accounts'

const WEEK = 7 * 86_400_000 // not-policy: part 5's "this week", the next seven days

export default {
  async value(actor: Actor) {
    if (actor.kind !== 'person' || !actor.accountId) return 0
    const at = nowMs()
    return (await first<{ n: number }>(`SELECT count(*) AS n FROM rehearsals_call_people p JOIN rehearsals_calls c ON c.id = p.call_id
      WHERE p.account_id IN (${accountScopeSql('?1')}) AND c.state = 'published' AND c.ends_at > ?2 AND coalesce(p.from_at, c.starts_at) < ?3`, actor.accountId, at, at + WEEK))?.n ?? 0 // not-policy: numbered parameters
  },
}
