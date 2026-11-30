// Rule G5: what merging this company into another would move, before it is confirmed.
import { getQuery, getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute, refuse } from '#kit'
import { requireCompany } from '../../../companies'
import { previewMerge } from '../../../merges'

export default defineRoute({
  ability: 'companies.company.merge',
  record: event => ['companies.company', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (event, { record }) => {
  const parsed = z.object({ intoId: z.string().min(1) }).safeParse(getQuery(event))
  if (!parsed.success) refuse('companies.merge.into', 'Say which company to merge into.', { status: 422 })
  const [merged, survivor] = await Promise.all([requireCompany(record!.id), requireCompany(parsed.data!.intoId)])
  return previewMerge(merged, survivor)
})
