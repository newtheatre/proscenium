// How many awards to the person's companies are live (offered or accepted): My account shows Funding awards only to them.
import type { Actor } from '#kit'
import { myAwards } from '../../awards-mine'

export default {
  async value(actor: Actor) {
    if (actor.kind !== 'person' || !actor.accountId) return 0
    return (await myAwards(actor)).filter(a => a.state === 'offered' || a.state === 'accepted').length
  },
}
