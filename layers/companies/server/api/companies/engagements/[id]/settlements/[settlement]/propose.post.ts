// Rule S5 (CO-32): proposes a draft, or a queried version again, to the contacts who receive settlements.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requireEngagement } from '../../../../../../engagements'
import { proposeSettlement } from '../../../../../../settlement-flow'
import { requireSettlement } from '../../../../../../settlements'

export default defineRoute({
  ability: 'companies.settlement.prepare',
  record: event => ['companies.engagement', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({}).strict(),
}, async (event, { actor, record, unit }) => {
  const settlement = await requireSettlement(getRouterParam(event, 'settlement', { decode: true }) ?? '', record!.id)
  await proposeSettlement(unit, actor, await requireEngagement(record!.id), settlement)
  return { proposed: true }
})
