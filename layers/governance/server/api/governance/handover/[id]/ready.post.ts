// GV-13 (H3): the outgoing holder, or whoever manages handover, marks the pack ready.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requireAccess, requirePack } from '../../../../handover/packs'
import { markReady } from '../../../../handover/write'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'write',
  input: z.object({}),
}, async (event, { actor, unit }) => {
  const pack = await requirePack(getRouterParam(event, 'id', { decode: true }) ?? '')
  await requireAccess(actor, pack, 'ready')
  await markReady(unit.view(), pack)
  return { ok: true }
})
