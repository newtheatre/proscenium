// The latest emails to one address, newest first, for the driver and the inbox page. Simulation only.
import { z } from 'zod'
import { defineRoute } from '#kit'
import { useContext } from '#kit/context'
import { mailKey, requireSimKey } from '../../utils/sim'

export default defineRoute({ public: true, rateLimit: 'default', input: z.object({ to: z.string().max(254) }) }, async (event, { input: query }) => {
  requireSimKey(event)
  if (!query.to.endsWith('.invalid')) return []
  const bucket = useContext().env.FILES!
  const listed = await bucket.list({ prefix: mailKey(query.to), limit: 1000 })
  const keys = listed.objects.map(o => o.key).sort().reverse().slice(0, 5)
  const out = []
  for (const key of keys) {
    const body = await bucket.get(key)
    if (body) out.push(await body.json())
  }
  return out
})
