// Collections for other charities (screen 25, FR-53): held ones first, then those handed over.
import { defineRoute, useSetting } from '#kit'
import { listCollections } from '../../../collections'

export default defineRoute({ ability: 'fundraising.collection.record', rateLimit: 'default' }, async (_event, { actor }) => ({
  enabled: await useSetting('fundraising.collections.enabled') as boolean,
  collections: await listCollections(),
  // The first counter cannot check their own count (SD3).
  you: actor.accountId ?? null,
}))
