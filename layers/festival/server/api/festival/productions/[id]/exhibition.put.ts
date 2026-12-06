// The exhibition's settings: when works are revealed, prices, enquiries and order (FE-10).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { exhibitionInput } from '../../../../inputs'
import { saveExhibition } from '../../../../works'

export default defineRoute({ ability: 'festival.work.manage', record: event => ['core.production', getRouterParam(event, 'id', { decode: true })], rateLimit: 'write', input: exhibitionInput }, async (_event, { input, record, unit }) => {
  await saveExhibition(unit, record!.id, input)
  return { ok: true }
})
