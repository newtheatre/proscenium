// A press on one agreement version (CO-18, rule A2 and A6): the engagement is the record checked, and
// the version must belong to it.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import type { sendAgreement } from './agreements'
import { requireAgreement } from './agreements'
import { requireEngagement } from './engagements'

type Act = (...args: Parameters<typeof sendAgreement>) => unknown

export const agreementAction = (act: Act) => defineRoute({
  ability: 'companies.agreement.manage',
  record: event => ['companies.engagement', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({}).strict(),
}, async (event, { actor, record, unit }) => {
  const engagement = await requireEngagement(record!.id)
  await act(unit, actor, engagement, await requireAgreement(getRouterParam(event, 'agreement') ?? '', engagement.id))
  return { done: true }
})
