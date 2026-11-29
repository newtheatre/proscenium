// Uploads a file to a grant application (FR-49). The body is the file's bytes; its name comes in the query.
import { getRequestHeader, getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute, refuse } from '#kit'
import { requireGrant } from '../../../../../grants'
import { grantFileLimit, uploadGrantFile } from '../../../../../grant-files'

const input = z.object({ name: z.string().trim().min(1).max(255) }) // not-policy: core's column limit for a file's name

export default defineRoute({
  ability: 'fundraising.grant.manage',
  record: event => ['fundraising.grant', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  body: 'binary',
  input,
}, async (event, { input, record, unit, actor }) => {
  const grant = await requireGrant(record!.id)
  if (Number(getRequestHeader(event, 'content-length') ?? 0) > await grantFileLimit()) refuse('core.files.too-large', 'This file is larger than an application\'s file may be.', { status: 413, fields: { file: 'too-large' } }) // not-policy: HTTP status
  const body = new Uint8Array(await event.req.arrayBuffer())
  return uploadGrantFile(unit.view(), actor, grant, { name: input.name, bytes: body ? new Uint8Array(body) : new Uint8Array() })
})
