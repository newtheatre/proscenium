// PD-34, PD-48: the console home card's productions with overdue tasks, the first three, each only if the reader may see its tasks.
import { defineRoute } from '#kit'
import { overdueByProduction } from '../../console-counts'

const SHOWN = 3 // not-policy: the card names the three most behind and counts the rest

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (_event, { actor }) => ({ productions: (await overdueByProduction(actor)).slice(0, SHOWN) }))
