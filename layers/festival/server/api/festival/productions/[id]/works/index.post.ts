// WK-1: a work added to a production, as a draft, making its exhibition with the first.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { workInput } from '../../../../../inputs'
import { addWork } from '../../../../../works'

export default defineRoute({ ability: 'festival.work.manage', record: event => ['core.production', getRouterParam(event, 'id', { decode: true })], rateLimit: 'write', input: workInput }, async (_event, { input, record, unit }) => addWork(unit, record!.id, input))
