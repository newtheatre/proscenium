// C1: the seasons that are festivals, and those that may become one, for whoever may see them.
import { defineRoute } from '#kit'
import { listFestivals } from '../../../festivals'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (_event, { actor }) => ({ items: await listFestivals(actor) }))
