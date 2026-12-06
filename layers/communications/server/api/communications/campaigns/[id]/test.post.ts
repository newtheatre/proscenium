// COM-13: the campaign as it stands, to the person pressing the button only.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { sendTest } from '../../../../campaigns'

export default defineRoute({ ability: 'communications.notice.send', record: e => ['communications.campaign', getRouterParam(e, 'id', { decode: true })], rateLimit: 'write', input: z.object({}).strict() }, async (event, { actor, unit }) => {
  await sendTest(unit.view(), actor, getRouterParam(event, 'id', { decode: true }) ?? '')
  return { sent: true }
})
