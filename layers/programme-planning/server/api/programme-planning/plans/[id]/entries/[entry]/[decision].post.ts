// PP-07 and rules E3 to E7: accept, decline or withdraw an entry that did not come from a call.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute, refuse } from '#kit'
import { accept, decline, withdraw } from '../../../../../../decisions'
import { requireEntry, requirePlan } from '../../../../../../plans'

const DECISIONS = ['accept', 'decline', 'withdraw'] as const

export default defineRoute({
  ability: 'programme-planning.entry.decide',
  record: event => ['programme-planning.entry', getRouterParam(event, 'entry', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({ version: z.number().int() }),
}, async (event, { input, unit }) => {
  const decision = getRouterParam(event, 'decision', { decode: true }) as typeof DECISIONS[number]
  if (!DECISIONS.includes(decision)) refuse('core.not-found', 'There is no such decision.', { status: 404 })
  const plan = await requirePlan(getRouterParam(event, 'id', { decode: true }) ?? '')
  const entry = await requireEntry(plan, getRouterParam(event, 'entry', { decode: true }))
  if (decision === 'accept') return { productionId: await accept(unit, plan, entry, input.version) }
  if (decision === 'decline') decline(unit, plan, entry, { version: input.version })
  else await withdraw(unit, plan, entry, { version: input.version })
  return { decided: decision }
})
