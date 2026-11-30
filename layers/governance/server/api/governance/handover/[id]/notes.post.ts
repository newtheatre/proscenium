// GV-13 (H2): the outgoing holder adds a note to the pack.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requireAccess, requirePack } from '../../../../handover/packs'
import { addNote, noteInput } from '../../../../handover/write'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'write',
  input: noteInput,
}, async (event, { actor, input, unit }) => {
  const pack = await requirePack(getRouterParam(event, 'id', { decode: true }) ?? '')
  await requireAccess(actor, pack, 'write')
  return { id: addNote(unit.view(), actor, pack, input) }
})
