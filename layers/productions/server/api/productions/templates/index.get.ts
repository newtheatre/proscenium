// S11: the production templates, archived last.
import { defineRoute } from '#kit'
import { listTemplates } from '../../../templates'

export default defineRoute({ ability: 'productions.template.manage', rateLimit: 'default' }, async () => ({ templates: await listTemplates() }))
