// An outlet's latest openings, for its page in Admin: each opens its record, which asks the same ability.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { listOpenings } from '../../../../openings'

const LATEST = 10 // not-policy: how many of an outlet's openings its page shows

export default defineRoute({ ability: 'bar.sale.view', rateLimit: 'default' }, async event => ({ openings: await listOpenings(LATEST, getRouterParam(event, 'id') ?? '') }))
