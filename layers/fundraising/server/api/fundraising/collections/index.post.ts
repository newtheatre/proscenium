// Records a collection for another charity as the first counter counted it (FR-53, SD8).
import { defineRoute } from '#kit'
import { collectionFields, recordCollection } from '../../../collections'

export default defineRoute({ ability: 'fundraising.collection.record', rateLimit: 'write', idempotent: true, input: collectionFields }, async (_event, { actor, input, unit }) => (
  { collectionId: await recordCollection(unit.view(), actor, input) }
))
