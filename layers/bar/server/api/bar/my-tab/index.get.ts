// "My bar tab" (S18): the holder's own staff tab, its sales and the self-service outlets.
import { z } from 'zod'
import { defineRoute } from '#kit'
import { myTab } from '../../../self-service'

export default defineRoute({ ability: 'bar.tab.hold', rateLimit: 'default', input: z.object({}).strict() }, async (_event, { actor }) => await myTab(actor))
