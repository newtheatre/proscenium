// WK-8: the linked artist hides the work's image or withdraws it, at once.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { takeDownInput } from '../../../../inputs'
import { takeDown } from '../../../../takedown'

export default defineRoute({ ability: 'festival.work.take-down', record: event => ['festival.work', getRouterParam(event, 'id')], rateLimit: 'write', input: takeDownInput }, async (_event, { actor, input, record, unit }) => takeDown(unit, actor, record!.id, input.what))
