// S11: one template and its items, in order, with the positions and departments to choose from.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { listTerms } from '#modules/core'
import { DEPARTMENT_VOCABULARY } from '../../../../../shared/productions'
import { listPositions } from '../../../../positions'
import { requireTemplate } from '../../../../templates'

export default defineRoute({
  ability: 'productions.template.manage',
  record: event => ['productions.template', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { record }) => {
  const [template, positions, departments] = await Promise.all([requireTemplate(record!.id), listPositions(), listTerms(DEPARTMENT_VOCABULARY, { group: 'production' })])
  return { template, positions: positions.filter(p => !p.archived).map(p => ({ id: p.id, name: p.name })), departments: departments.map(d => ({ id: d.id, label: d.label })) }
})
