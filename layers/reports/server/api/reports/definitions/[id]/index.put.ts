// Changes a saved report: its maker, or a manager.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { definitionInput, updateDefinition } from '../../../../definitions'

export default defineRoute({ ability: 'reports.report.create', rateLimit: 'default', input: definitionInput }, async (event, { actor, input, unit }) => {
  await updateDefinition(unit.view(), actor, getRouterParam(event, 'id', { decode: true })!, input)
  return { ok: true }
})
