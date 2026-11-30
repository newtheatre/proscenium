// The work's image taken out of use; labels still print without it.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { emptyInput } from '../../../../inputs'
import { removeImage } from '../../../../works'

export default defineRoute({ ability: 'festival.work.manage', record: event => ['festival.work', getRouterParam(event, 'id', { decode: true })], rateLimit: 'write', input: emptyInput }, async (_event, { record, unit }) => {
  await removeImage(unit, record!.id)
  return { ok: true }
})
