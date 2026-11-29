// GV-13 (H2): a line ticked or unticked; either holder may still tick once the pack is received.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requireAccess, requirePack } from '../../../../../../handover/packs'
import { tickInput, tickItem } from '../../../../../../handover/write'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'write',
  input: tickInput,
}, async (event, { actor, input, unit }) => {
  const pack = await requirePack(getRouterParam(event, 'id', { decode: true }) ?? '')
  await requireAccess(actor, pack, 'tick')
  tickItem(unit.view(), actor, pack, { itemId: getRouterParam(event, 'itemId', { decode: true }) ?? '', done: input.done })
  return { ok: true }
})
