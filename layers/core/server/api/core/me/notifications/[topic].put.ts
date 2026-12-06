// Switch one optional kind of message on or off, by email and in the inbox together (FH-6), and for a
// kind that may wait for a digest, how often its email comes (C-33). Leaving `digest` out keeps it.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { isMember } from '../../../../interface/viewer'
import { setTopic } from '../../../../notifications/preferences'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'write',
  input: z.object({ on: z.boolean(), digest: z.enum(['immediate', 'daily', 'weekly']).optional() }).strict(),
}, async (event, { input, unit, actor }) => {
  const topic = getRouterParam(event, 'topic', { decode: true }) ?? ''
  await setTopic(unit, actor.accountId!, await isMember(actor), topic, input.on, input.digest)
  unit.audit({ action: 'update', record: ['core.account', actor.accountId!], detail: { topic, on: input.on, ...input.digest ? { digest: input.digest } : {} } })
  return { topic, on: input.on, ...input.digest ? { digest: input.digest } : {} }
})
