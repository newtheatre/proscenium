// GV-13 (H2): a note rewritten while the pack is not yet received.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { requireAccess, requirePack } from '../../../../../handover/packs'
import { changeNote, noteInput } from '../../../../../handover/write'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'write',
  input: noteInput,
}, async (event, { actor, input, unit }) => {
  const pack = await requirePack(getRouterParam(event, 'id') ?? '')
  await requireAccess(actor, pack, 'write')
  changeNote(unit.view(), pack, getRouterParam(event, 'noteId') ?? '', input)
  return { ok: true }
})
