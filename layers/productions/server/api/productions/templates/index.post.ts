// PD-11: a new production template, with no items yet.
import { defineRoute } from '#kit'
import { addTemplate, templateInput } from '../../../templates'

export default defineRoute({ ability: 'productions.template.manage', rateLimit: 'write', idempotent: true, input: templateInput }, async (_event, { actor, input, unit }) => ({ id: addTemplate(unit.view(), actor, input) }))
