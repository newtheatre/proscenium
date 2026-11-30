// FR-24: uploads a signed paper form's scan before the form is entered. The body is the file's bytes;
// its name comes in the query. The answer names the declaration id the form is then entered under.
import { getRequestHeader } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute, refuse } from '#kit'
import { scanLimit, uploadScan } from '../../../declaration-scans'

const input = z.object({ name: z.string().trim().min(1).max(255) }) // not-policy: core's column limit for a file's name

export default defineRoute({ ability: 'fundraising.declaration.manage', rateLimit: 'write', body: 'binary', input }, async (event, { input, unit, actor }) => {
  if (Number(getRequestHeader(event, 'content-length') ?? 0) > await scanLimit()) refuse('core.files.too-large', 'This file is larger than a scan may be.', { status: 413, fields: { file: 'too-large' } }) // not-policy: HTTP status
  const body = new Uint8Array(await event.req.arrayBuffer())
  return uploadScan(unit.view(), actor, { name: input.name, bytes: body ? new Uint8Array(body) : new Uint8Array() })
})
