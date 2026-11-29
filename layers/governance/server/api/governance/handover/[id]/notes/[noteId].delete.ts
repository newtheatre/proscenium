// GV-13 (H2): a note taken out while the pack is not yet received.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requireAccess, requirePack } from '../../../../../handover/packs'
import { removeNote } from '../../../../../handover/write'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'write',
  input: z.object({}),
}, async (event, { actor, unit }) => {
  const pack = await requirePack(getRouterParam(event, 'id', { decode: true }) ?? '')
  await requireAccess(actor, pack, 'write')
  removeNote(unit.view(), pack, getRouterParam(event, 'noteId', { decode: true }) ?? '')
  return { ok: true }
})
