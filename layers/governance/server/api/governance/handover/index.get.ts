// GV-12 to GV-14: the packs a person may open; every pack for whoever manages handover.
import { defineRoute } from '#kit'
import { listRow } from '../../../handover/detail'
import { packsFor } from '../../../handover/packs'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'default',
}, async (_event, { actor }) => ({ packs: await Promise.all((await packsFor(actor)).map(listRow)) }))
