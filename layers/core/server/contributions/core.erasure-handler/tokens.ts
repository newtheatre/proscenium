// Erasure: a sign-in link sent before the account existed keeps the address and no account, so the
// registry's account match misses it; every token sent to one of the person's addresses goes.
import type { ErasureHandler } from '../../points/erasure-handler'

export default {
  async erase(unit, subject) {
    if (!subject.emails.length) return
    unit.add({ sql: 'DELETE FROM core_account_tokens WHERE address IN (SELECT value FROM json_each(?))', params: [JSON.stringify(subject.emails)] })
  },
} satisfies ErasureHandler
