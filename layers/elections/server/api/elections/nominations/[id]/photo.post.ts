// EL-15: the nominee uploads a photo for their nomination; the body is the file's bytes and its name
// comes in the query. Core checks the file's kind and strips its metadata before it is served.
import { getRequestHeader, getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute, refuse } from '#kit'
import { requireOwnNomination } from '../../../../nominations'
import { photoLimit, uploadPhoto } from '../../../../photos'

const input = z.object({ name: z.string().trim().min(1).max(255) }) // not-policy: core's column limit for a file's name

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', body: 'binary', input }, async (event, { actor, input, unit }) => {
  const nomination = await requireOwnNomination(actor, getRouterParam(event, 'id', { decode: true }) ?? '')
  if (Number(getRequestHeader(event, 'content-length') ?? 0) > await photoLimit()) refuse('core.files.too-large', 'This file is larger than a photo may be.', { status: 413, fields: { file: 'too-large' } })
  const body = new Uint8Array(await event.req.arrayBuffer())
  return uploadPhoto(unit.view(), actor, nomination, { name: input.name, bytes: body ? new Uint8Array(body) : new Uint8Array() })
})
