// Back to draft, while sending has not started (part 3).
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { unscheduleCampaign } from '../../../../campaigns'

export default defineRoute({ ability: 'communications.notice.send', record: e => ['communications.campaign', getRouterParam(e, 'id')], rateLimit: 'write', input: z.object({}).strict() }, async (event, { unit }) => {
  await unscheduleCampaign(unit.view(), getRouterParam(event, 'id') ?? '')
  return { state: 'draft' }
})
