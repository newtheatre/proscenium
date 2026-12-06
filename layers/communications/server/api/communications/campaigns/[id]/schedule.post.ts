// COM-15: send now or at a time. The content checks run again and the sending domain must be verified.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { scheduleCampaign } from '../../../../campaigns'
import { scheduleInput } from '../../../../inputs'

export default defineRoute({ ability: 'communications.notice.send', record: e => ['communications.campaign', getRouterParam(e, 'id', { decode: true })], rateLimit: 'write', idempotent: true, input: scheduleInput }, async (event, { input, actor, unit }) => {
  return await scheduleCampaign(unit.view(), actor, getRouterParam(event, 'id', { decode: true }) ?? '', input.at)
})
