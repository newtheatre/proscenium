// The members' home card "Your handover": packs ready for the person to receive as incoming holder.
import type { Actor } from '#kit'
import { incomingPacks } from '../../handover/packs'

export default {
  async value(actor: Actor) {
    return (await incomingPacks(actor)).filter(p => p.state === 'ready').length
  },
}
