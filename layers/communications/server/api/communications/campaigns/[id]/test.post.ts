// COM-13: the campaign as it stands, to the person pressing the button only.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { sendTest } from '../../../../campaigns'

export default defineRoute({ ability: 'communications.notice.send', record: e => ['communications.campaign', getRouterParam(e, 'id')], rateLimit: 'write', input: z.object({}).strict() }, async (event, { actor, unit }) => {
  await sendTest(unit.view(), actor, getRouterParam(event, 'id') ?? '')
  return { sent: true }
})
