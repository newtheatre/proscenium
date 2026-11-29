// One copy: its question, its state and, once done, the table as it stood.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { openRun } from '../../../../runs'

export default defineRoute({ ability: 'reports.report.view', rateLimit: 'default' }, async (event, { actor }) => openRun(actor, getRouterParam(event, 'id', { decode: true })!))
