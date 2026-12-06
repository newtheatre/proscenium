// PP-38: the console home card's seasons with proposals to decide; each is only what the reader may decide.
import { defineRoute } from '#kit'
import { proposalsToDecide } from '../../to-decide'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (_event, { actor }) => ({ seasons: await proposalsToDecide(actor, { closing: true }) }))
