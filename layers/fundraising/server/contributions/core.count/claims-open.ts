// Gift Aid claims still to be made ready, submitted or recorded as paid: the console home card's count.
import { can, first, type Actor } from '#kit'

export default {
  async value(actor: Actor) {
    if (!(await can(actor, 'fundraising.claim.prepare')).allowed) return 0
    return (await first<{ n: number }>("SELECT count(*) AS n FROM fundraising_claims WHERE state IN ('draft', 'ready', 'submitted')"))?.n ?? 0
  },
}
