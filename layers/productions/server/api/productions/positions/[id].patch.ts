// PD-01: edit, sort, archive or restore a position. Team rows keep pointing at an archived one.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { changePosition, positionPatch, requirePosition } from '../../../positions'

export default defineRoute({
  ability: 'productions.position.manage',
  record: event => ['productions.position', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: positionPatch,
}, async (_event, { input, record, unit }) => {
  await changePosition(unit.view(), await requirePosition(record!.id), input)
  return { ok: true }
})
