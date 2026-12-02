// Ruling 17: 1 for someone with an open staff tab who no longer holds bar.tab.hold, so My bar tab shows to them.
import { can, first, type Actor } from '#kit'
import { accountScopeSql } from '#kit/accounts'

export default {
  async value(actor: Actor) {
    if (actor.kind !== 'person' || !actor.accountId || (await can(actor, 'bar.tab.hold')).allowed) return 0
    return await first(`SELECT 1 FROM bar_tabs WHERE kind = 'staff' AND state IN ('open', 'settling') AND holder_account IN (${accountScopeSql('?1')})`, actor.accountId) ? 1 : 0
  },
}
