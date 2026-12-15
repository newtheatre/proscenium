// A2: the works credited to the person asking (WK-8).
import { defineRoute } from '#kit'
import { myWorks } from '../../../takedown'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (_event, { actor }) => myWorks(actor))
