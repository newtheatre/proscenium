// GV-01: every body, in order, archived ones last.
import { defineRoute } from '#kit'
import { listBodies } from '../../../bodies'

export default defineRoute({ ability: 'governance.term.view', rateLimit: 'default' }, async () => ({ bodies: await listBodies() }))
