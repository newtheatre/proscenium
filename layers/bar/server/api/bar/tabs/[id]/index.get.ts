// One bar tab (S17): what it owes, its sales and payment, and whether this person may write it off.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { tabRecord } from '../../../../tab-records'

export default defineRoute({ ability: 'bar.tab.view', rateLimit: 'default', input: z.object({}).strict() }, async (event, { actor }) => await tabRecord(actor, getRouterParam(event, 'id', { decode: true })!))
