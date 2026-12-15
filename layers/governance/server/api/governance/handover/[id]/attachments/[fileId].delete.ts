// Part 5: a file taken out of the pack, while it is not received (H2).
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { removeAttachment } from '../../../../../handover/attachments'
import { requireAccess, requirePack } from '../../../../../handover/packs'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'write',
  input: z.object({}),
}, async (event, { actor, unit }) => {
  const pack = await requirePack(getRouterParam(event, 'id') ?? '')
  await requireAccess(actor, pack, 'write')
  await removeAttachment(unit.view(), pack, getRouterParam(event, 'fileId') ?? '')
  return { ok: true }
})
