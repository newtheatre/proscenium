// GV-14 (H4): only the holder of the incoming term marks the pack received.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { incomingTermOf, requireAccess, requirePack } from '../../../../handover/packs'
import { receivePack } from '../../../../handover/write'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'write',
  input: z.object({}),
}, async (event, { actor, unit }) => {
  const pack = await requirePack(getRouterParam(event, 'id', { decode: true }) ?? '')
  await requireAccess(actor, pack, 'receive')
  await receivePack(unit.view(), actor, pack, (await incomingTermOf(actor, pack))!)
  return { ok: true }
})
