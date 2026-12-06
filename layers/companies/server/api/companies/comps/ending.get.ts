// CT10: live complimentary tickets arrangements ending soon, for the console home card.
import { defineRoute } from '#kit'
import { arrangementsEnding } from '../../../comp-arrangements'

export default defineRoute({
  ability: 'companies.comps.manage',
  rateLimit: 'default',
}, async () => ({ ending: await arrangementsEnding() }))
