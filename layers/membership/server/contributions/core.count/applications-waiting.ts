// Applications waiting on staff for a check or approval (V2, AP2), beside the Members entry and on the console home card.
import { can, first, type Actor } from '#kit'
import { AWAITING_ADDRESS } from '../../joining'

export default {
  async value(actor: Actor) {
    if (!(await can(actor, 'membership.membership.view')).allowed) return 0
    return (await first<{ n: number }>(`SELECT count(*) AS n FROM membership_memberships m WHERE m.state = 'pending' AND ((m.needs_verification = 1 AND m.verified_at IS NULL AND NOT ${AWAITING_ADDRESS}) OR (m.needs_approval = 1 AND m.approved_at IS NULL))`))?.n ?? 0
  },
}
