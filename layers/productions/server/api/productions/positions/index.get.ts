// S10: the positions by department, with the production departments and credit sections to choose from.
import { defineRoute } from '#kit'
import { listTerms } from '#modules/core'
import { DEPARTMENT_VOCABULARY } from '../../../../shared/productions'
import { listPositions } from '../../../positions'
import { requirementChoices } from '../../../training'

export default defineRoute({ ability: 'productions.position.manage', rateLimit: 'default' }, async () => {
  const [positions, departments, sections] = await Promise.all([listPositions(), listTerms(DEPARTMENT_VOCABULARY, { group: 'production' }), listTerms('core.credit-section')])
  const term = (t: { id: string, label: string }) => ({ id: t.id, label: t.label })
  const choices = await requirementChoices(positions.flatMap(p => p.requirements))
  return { positions, departments: departments.map(term), sections: sections.map(term), requirementOptions: choices.options, requirementLabels: choices.labels }
})
