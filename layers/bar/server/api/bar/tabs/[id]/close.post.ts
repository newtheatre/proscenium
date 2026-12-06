// Closes a floating tab that owes nothing (ruling 16).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { closeEmptyTab } from '../../../../tabs'

export default defineRoute({ ability: 'bar.tab.open', rateLimit: 'write', input: z.object({}).strict() }, async (event, { unit }) => {
  await closeEmptyTab(unit, getRouterParam(event, 'id', { decode: true })!)
  return { closed: true }
})
