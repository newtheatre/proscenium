// Saves the theatre's draft of a message; a variable the type does not fill is refused (C-31).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { saveDraft, wordsInput } from '../../../../notifications/templates'

export default defineRoute({ ability: 'core.template.edit', rateLimit: 'write', input: wordsInput }, async (event, { input, unit }) => {
  await saveDraft(unit, getRouterParam(event, 'type', { decode: true }) ?? '', input)
  return { saved: true }
})
