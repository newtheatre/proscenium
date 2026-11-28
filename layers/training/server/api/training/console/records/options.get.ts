// What K5 and K7 filter by, and whether the reader may export.
import { defineRoute } from '#kit'
import { recordOptions } from '../../../../console-people'

export default defineRoute({ ability: 'training.record.view', rateLimit: 'default' }, async (_event, { actor }) => recordOptions(actor))
