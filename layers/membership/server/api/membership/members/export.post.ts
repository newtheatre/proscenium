// Exports the members list (MEM-27): the view the person is looking at, as its query, made in the
// background and delivered through Files. See server/exporting.ts.
import { z } from 'zod'
import { defineRoute } from '#kit'
import { queueExport } from '../../../exporting'

export default defineRoute({
  ability: 'membership.membership.export',
  rateLimit: 'export',
  input: z.record(z.string(), z.union([z.string().max(500), z.array(z.string().max(500)).max(50)])), // not-policy: bounds on a list's query
}, (_event, { input, actor, unit }) => {
  queueExport(unit, actor, input)
  return { queued: true }
})
