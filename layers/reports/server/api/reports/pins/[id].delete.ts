// Unpins a report from a post; the toast's Undo pins it again with the answer's report and post (REP-26).
import { z } from 'zod'
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { removePin } from '../../../pins'

export default defineRoute({ ability: 'reports.report.manage', rateLimit: 'default', input: z.object({}).strict() }, async (event, { unit }) => removePin(unit.view(), getRouterParam(event, 'id', { decode: true })!))
