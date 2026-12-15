// S10, AV-17: turns a found time into the target's draft, made by its owner; a poll records what it became.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { openTargetInput } from '../../../../inputs'
import { openTarget } from '../../../../targets'

export default defineRoute({ ability: 'availability.find.use', rateLimit: 'write', idempotent: true, input: openTargetInput },
  async (event, { actor, input, unit }) => openTarget(unit.view(), actor, getRouterParam(event, 'id')!, input))
