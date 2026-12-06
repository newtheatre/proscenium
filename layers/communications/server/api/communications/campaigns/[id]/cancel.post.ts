// Cancel a campaign that is going out: who is still pending is left out; what core holds still goes.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { cancelCampaign } from '../../../../campaigns'

export default defineRoute({ ability: 'communications.notice.send', record: e => ['communications.campaign', getRouterParam(e, 'id', { decode: true })], rateLimit: 'write', input: z.object({}).strict() }, async (event, { unit }) => {
  await cancelCampaign(unit.view(), getRouterParam(event, 'id', { decode: true }) ?? '')
  return { state: 'cancelled' }
})
