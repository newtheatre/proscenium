// bar.tab-holder (part 4): may hold a staff tab, or holds an open one. A standing, so a holder with no
// other tie to the theatre reaches "My bar tab" in the members' area; it grants no ability.
import { all, defineFact, first } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { holdersOf } from '#modules/core'

const OPEN = "kind = 'staff' AND state IN ('open', 'settling')"

export default defineFact(async (actor) => {
  if (actor.kind !== 'person' || !actor.accountId) return false
  if (await first(`SELECT 1 FROM bar_tabs WHERE ${OPEN} AND holder_account IN (${accountScopeSql('?1')})`, actor.accountId)) return true
  return (await holdersOf('bar.tab.hold')).includes(actor.accountId)
}, {
  holders: async () => {
    const open = await all<{ id: string }>(`SELECT DISTINCT holder_account AS id FROM bar_tabs WHERE ${OPEN} AND holder_account IS NOT NULL`)
    return [...new Set([...open.map(r => r.id), ...await holdersOf('bar.tab.hold')])]
  },
})
