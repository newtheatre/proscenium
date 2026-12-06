// A press on one agreement version (CO-18, rule A2 and A6): the engagement is the record checked, and
// the version must belong to it.
import { getRouterParam, type RequestEvent } from 'nuxt/server'
import type { RouteContext } from '#kit'
import type { sendAgreement } from './agreements'
import { requireAgreement } from './agreements'
import { requireEngagement } from './engagements'

type Act = (...args: Parameters<typeof sendAgreement>) => unknown

export const engagementRecord = (event: RequestEvent) => ['companies.engagement', getRouterParam(event, 'id', { decode: true })] as const

export const onAgreement = (act: Act) => async (event: RequestEvent, { actor, record, unit }: RouteContext<Record<string, never>>) => {
  const engagement = await requireEngagement(record!.id)
  await act(unit, actor, engagement, await requireAgreement(getRouterParam(event, 'agreement', { decode: true }) ?? '', engagement.id))
  return { done: true }
}
