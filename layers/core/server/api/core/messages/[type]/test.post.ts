// "Send me a test": the message as its draft stands, to the person pressing the button only (C-31).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { sendTemplateTest } from '../../../../notifications/preview'

export default defineRoute({ ability: 'core.template.edit', rateLimit: 'write', input: z.object({}).strict() }, async (event, { unit }) => {
  await sendTemplateTest(unit, getRouterParam(event, 'type', { decode: true }) ?? '')
  return { sent: true }
})
