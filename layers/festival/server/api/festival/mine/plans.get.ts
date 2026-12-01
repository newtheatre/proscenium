// A1: My plan across every festival the person has starred in.
import { defineRoute } from '#kit'
import { myPlans } from '../../../plan'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (_event, { actor }) => ({ plans: await myPlans(actor) }))
