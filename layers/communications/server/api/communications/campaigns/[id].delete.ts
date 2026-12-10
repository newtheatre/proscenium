// A draft that was never scheduled (part 3).
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { deleteDraft } from '../../../campaigns'

export default defineRoute({ ability: 'communications.notice.send', record: e => ['communications.campaign', getRouterParam(e, 'id')], rateLimit: 'write', input: z.object({}).strict() }, async (event, { unit, actor }) => {
  await deleteDraft(unit.view(), actor, getRouterParam(event, 'id') ?? '')
  return { deleted: true }
})
