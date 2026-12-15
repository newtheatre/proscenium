// The promotions, with the kinds of item one can apply to and each kind's pickers, as the selling
// modules switched on describe them (promotions.target), and the requirements one can be limited to.
import { defineRoute, requirements } from '#kit'
import { formKinds, listPromotions } from '../../promotions'

export default defineRoute({
  ability: 'promotions.promotion.manage',
  rateLimit: 'default',
}, async () => {
  const rows = await listPromotions()
  return { rows, kinds: await formKinds(), requirementChoices: await requirements.choices(rows.flatMap(r => r.requirementRefs), () => true) }
})
