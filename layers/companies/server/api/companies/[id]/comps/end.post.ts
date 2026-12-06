// CT10: ends a company's complimentary tickets arrangement; tickets already issued stand.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { endArrangement } from '../../../../comp-arrangements'

export default defineRoute({
  ability: 'companies.comps.manage',
  record: event => ['companies.company', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({}),
}, (_event, { record, unit }) => {
  endArrangement(unit, record!.id)
  return { ok: true }
})
