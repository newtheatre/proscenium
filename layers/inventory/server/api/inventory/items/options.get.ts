// What the add and edit forms choose from (S3): the categories this person may add to, with the
// inspections each brings, the active locations, the kit tags, and the requirements to choose (K1).
import { z } from 'zod'
import { defineRoute, first, refuse, requirements } from '#kit'
import { listTerms } from '#modules/core'
import { listCategories, offeredForKit } from '../../../departments'
import { listKinds } from '../../../kinds'
import { listLocations } from '../../../locations'
import { departmentsFor } from '../../../reading'
import type { ItemOptions } from '../../../../shared/items'

/** The requirements the item being changed holds, so the form can name them; none for a new item. */
async function heldBy(itemId: string | undefined, departmentIds: string[]): Promise<string[]> {
  if (!itemId) return []
  const row = await first<{ requirements: string }>(`SELECT i.requirements FROM inventory_items i JOIN inventory_categories c ON c.id = i.category_id
    WHERE i.id = ? AND c.department_id IN (SELECT value FROM json_each(?))`, itemId, JSON.stringify(departmentIds))
  return row ? JSON.parse(row.requirements) as string[] : []
}

export default defineRoute({ ability: 'signed-in', rateLimit: 'default', input: z.object({ item: z.string().min(1).max(40).optional() }) }, async (_event, { actor, input }) => { // not-policy: an id's shape
  const departments = await departmentsFor(actor, 'inventory.item.edit')
  if (!departments.length) refuse('core.access.denied', 'You do not have permission to do this.', { status: 403, remedy: 'Ask an administrator for this permission.' })
  const ids = departments.map(d => d.id)
  const [categories, kinds, locations, tags, held] = await Promise.all([listCategories(), listKinds(), listLocations(), listTerms('inventory.tag'), heldBy(input.item, ids)])
  const kindName = new Map(kinds.map(k => [k.id, k.name]))
  return {
    departments,
    categories: categories.filter(c => c.state === 'active' && ids.includes(c.departmentId))
      .map(c => ({ id: c.id, name: c.name, departmentId: c.departmentId, kinds: c.kindIds.map(id => kindName.get(id) ?? '').filter(Boolean), requirements: c.requirements })),
    locations: locations.filter(l => l.state === 'active').map(l => ({ id: l.id, name: l.name, parentId: l.parentId })),
    tags: tags.map(t => ({ id: t.id, label: t.label })),
    requirementChoices: await requirements.choices(held, offeredForKit),
  } satisfies ItemOptions
})
