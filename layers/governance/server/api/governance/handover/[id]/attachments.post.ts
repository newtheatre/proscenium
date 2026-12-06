// Part 5: a file uploaded to the pack's slot, once checked, is put in the pack (H2: not once received).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { addAttachment } from '../../../../handover/attachments'
import { requireAccess, requirePack } from '../../../../handover/packs'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'write',
  input: z.object({ fileId: z.string().min(1).max(64) }), // not-policy: shape bound
}, async (event, { actor, input, unit }) => {
  const pack = await requirePack(getRouterParam(event, 'id', { decode: true }) ?? '')
  await requireAccess(actor, pack, 'write')
  await addAttachment(unit.view(), pack, input.fileId)
  return { id: input.fileId }
})
