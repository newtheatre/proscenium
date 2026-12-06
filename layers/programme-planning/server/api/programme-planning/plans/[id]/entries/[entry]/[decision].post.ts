// PP-07 and rules E3 to E7: accept, decline or withdraw an entry. A call's entry accepted or declined
// here moves its response too, so the board and the review never disagree.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute, refuse } from '#kit'
import { accept, decline, withdraw } from '../../../../../../decisions'
import { decideCall } from '../../../../../../call'
import { requireEntry, requirePlan } from '../../../../../../plans'
import { onEntry } from '../../../../../../people'

const DECISIONS = ['accept', 'decline', 'withdraw'] as const

export default defineRoute({
  ability: 'programme-planning.entry.decide',
  record: event => ['programme-planning.entry', getRouterParam(event, 'entry', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({ version: z.number().int() }),
}, async (event, { input, actor, unit }) => {
  const decision = getRouterParam(event, 'decision', { decode: true }) as typeof DECISIONS[number]
  if (!DECISIONS.includes(decision)) refuse('core.not-found', 'There is no such decision.', { status: 404 })
  const plan = await requirePlan(getRouterParam(event, 'id', { decode: true }) ?? '')
  const entry = await requireEntry(plan, getRouterParam(event, 'entry', { decode: true }))
  // The ability's owner rule refuses the applicant; somebody on the entry's people is refused the same way.
  if (actor.accountId && await onEntry(entry.id, actor.accountId))
    refuse('programme-planning.entry.on-it', 'You are on this entry, so somebody else decides it.', { status: 403 })
  if (decision !== 'withdraw') await decideCall(unit, entry, decision === 'accept' ? 'approved' : 'declined', actor)
  if (decision === 'accept') return { productionId: await accept(unit, plan, entry, { version: input.version }) }
  if (decision === 'decline') decline(unit, plan, entry, { version: input.version })
  else await withdraw(unit, plan, entry, { version: input.version })
  return { decided: decision }
})
