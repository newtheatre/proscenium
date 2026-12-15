// Funding awards to the companies the person asking acts for (BC-39).
import { defineRoute } from '#kit'
import { myAwards } from '../../../awards-mine'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (_event, { actor }) => ({ awards: await myAwards(actor) }))
