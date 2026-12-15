// COM-15: send now or at a time. The content checks run again and the sending domain must be verified.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { scheduleCampaign } from '../../../../campaigns'
import { scheduleInput } from '../../../../inputs'

export default defineRoute({ ability: 'communications.notice.send', record: e => ['communications.campaign', getRouterParam(e, 'id')], rateLimit: 'write', idempotent: true, input: scheduleInput }, async (event, { input, actor, unit }) => {
  return await scheduleCampaign(unit.view(), actor, getRouterParam(event, 'id') ?? '', input.at)
})
