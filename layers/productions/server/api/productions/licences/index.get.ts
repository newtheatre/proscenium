// S7: every licence across productions, by state or with a return outstanding.
import { getQuery } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { LICENCE_STATES } from '../../../../shared/rights'
import { allLicences } from '../../../licences'

const query = z.object({ state: z.enum(LICENCE_STATES).optional(), returnDue: z.enum(['1']).optional() })

export default defineRoute({ ability: 'productions.licence.view', rateLimit: 'default' }, async (event) => {
  const q = query.parse(getQuery(event))
  return { licences: await allLicences({ state: q.state, returnDue: q.returnDue === '1' }) }
})
