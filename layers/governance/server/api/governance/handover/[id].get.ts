// GV-13, GV-14: one pack, for its holders and whoever manages handover.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { packDetail } from '../../../handover/detail'
import { requirePack } from '../../../handover/packs'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'default',
}, async (event, { actor }) => packDetail(actor, await requirePack(getRouterParam(event, 'id', { decode: true }) ?? '')))
