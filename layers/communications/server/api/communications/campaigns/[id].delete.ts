// A draft that was never scheduled (part 3).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { deleteDraft } from '../../../campaigns'

export default defineRoute({ ability: 'communications.notice.send', record: e => ['communications.campaign', getRouterParam(e, 'id', { decode: true })], rateLimit: 'write', input: z.object({}).strict() }, async (event, { unit }) => {
  deleteDraft(unit.view(), getRouterParam(event, 'id', { decode: true }) ?? '')
  return { deleted: true }
})
