// Collections counted by someone else and waiting for a second counter (SD3): the console home card's count.
import { can, first, type Actor } from '#kit'
import { accountScopeSql } from '#kit/accounts'

export default {
  async value(actor: Actor) {
    if (actor.kind !== 'person' || !actor.accountId || !(await can(actor, 'fundraising.collection.record')).allowed) return 0
    const n = await first<{ n: number }>(
      `SELECT count(*) AS n FROM fundraising_collections WHERE checked_by_id IS NULL AND counted_by_id NOT IN (${accountScopeSql('?1')})`, actor.accountId)
    return n?.n ?? 0
  },
}
