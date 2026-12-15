// A described upload put to use as the work's image, setting any earlier one aside.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { imageInput } from '../../../../inputs'
import { useImage } from '../../../../works'

export default defineRoute({ ability: 'festival.work.manage', record: event => ['festival.work', getRouterParam(event, 'id')], rateLimit: 'write', input: imageInput }, async (_event, { input, record, unit }) => {
  await useImage(unit, record!.id, input.fileId)
  return { ok: true }
})
