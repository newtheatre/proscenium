// The competencies the signed-in person holds now, each with its name, until when and the route held by.
import { all, defineRoute } from '#kit'
import { competenciesOf } from '../../../verdicts'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'default',
}, async (_event, { actor }) => {
  const held = await competenciesOf(actor.accountId!)
  const named = new Map((await all<{ id: string, title: string, slug: string }>('SELECT id, title, slug FROM training_competencies WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(held.map(h => h.competencyId)))).map(c => [c.id, c]))
  return { competencies: held.map(h => ({ ...h, title: named.get(h.competencyId)?.title ?? '', slug: named.get(h.competencyId)?.slug ?? '' })) }
})
