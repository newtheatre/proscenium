// GV-13 (H2): a checklist line added to this pack only.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requireAccess, requirePack } from '../../../../handover/packs'
import { addItem, itemInput } from '../../../../handover/write'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'write',
  input: itemInput,
}, async (event, { actor, input, unit }) => {
  const pack = await requirePack(getRouterParam(event, 'id', { decode: true }) ?? '')
  await requireAccess(actor, pack, 'write')
  return { id: addItem(unit.view(), pack, input) }
})
