// Erasure waits while the person holds a bar tab that is open or being paid (part 4): a debt is not erased.
import { first } from '#kit'
import { accountScopeSql } from '#kit/accounts'

export default {
  async holds(accountId: string) {
    const owed = await first(`SELECT 1 FROM bar_tabs WHERE holder_account IN (${accountScopeSql('?1')}) AND state IN ('open', 'settling') LIMIT 1`, accountId)
    return owed ? ['bar.unpaid-tab'] : []
  },
} satisfies { holds: (accountId: string) => Promise<string[]> }
