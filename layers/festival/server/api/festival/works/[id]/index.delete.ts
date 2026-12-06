// WK-5: a draft work deleted, its image with it.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { emptyInput } from '../../../../inputs'
import { deleteWork } from '../../../../works'

export default defineRoute({ ability: 'festival.work.manage', record: event => ['festival.work', getRouterParam(event, 'id', { decode: true })], rateLimit: 'write', input: emptyInput }, async (_event, { record, unit }) => {
  await deleteWork(unit, record!.id)
  return { ok: true }
})
