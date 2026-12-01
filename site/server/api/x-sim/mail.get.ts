// The latest emails to one address, newest first, for the driver. Simulation only.
import { getQuery } from 'h3'
import { useContext } from '#kit/context'
import { mailKey, requireSimKey } from '../../utils/sim'

export default defineEventHandler(async (event) => {
  requireSimKey(event)
  const to = String(getQuery(event).to ?? '')
  if (!to.endsWith('.invalid')) return []
  const bucket = useContext().env.FILES!
  const listed = await bucket.list({ prefix: mailKey(to), limit: 1000 })
  const keys = listed.objects.map(o => o.key).sort().reverse().slice(0, 5)
  const out = []
  for (const key of keys) {
    const body = await bucket.get(key)
    if (body) out.push(await body.json())
  }
  return out
})
