// The messages a theatre may reword (C-31): every worded type of a module that is on.
import { defineRoute } from '#kit'
import { messageTypes } from '../../../notifications/templates'

export default defineRoute({ ability: 'core.template.edit', rateLimit: 'default' }, async () => ({ types: await messageTypes() }))
