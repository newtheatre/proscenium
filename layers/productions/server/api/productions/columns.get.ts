// PD-34: Productions' columns on the console's productions list, once for the page.
import { defineRoute } from '#kit'
import { listColumns } from '../../columns'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (_event, { actor }) => ({ rows: await listColumns(actor) }))
