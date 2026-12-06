// GV-01.1: edit, sort, archive or restore a body. An archived body takes no new terms.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { bodyPatch, changeBody, requireBody } from '../../../bodies'

export default defineRoute({
  ability: 'governance.body.manage',
  record: event => ['governance.body', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: bodyPatch,
}, async (_event, { input, record, unit }) => {
  await changeBody(unit.view(), await requireBody(record!.id), input)
  return { ok: true }
})
