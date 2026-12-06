// The festival map (part 3): a described upload put to use, setting any earlier map aside.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { festivalFor } from '../../../../festivals'
import { imageInput } from '../../../../inputs'
import { useMap } from '../../../../map'

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', input: imageInput }, async (event, { input, actor, unit }) => {
  await useMap(unit, await festivalFor(actor, getRouterParam(event, 'id', { decode: true }), 'festival.festival.manage'), input.fileId)
  return { ok: true }
})
