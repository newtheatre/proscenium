// Uploads a receipt photo or PDF for an item (BC-19), by the claim's claimant: a member, or a company's
// contact claiming against an award (BC-39). The body is the file's bytes; its name comes in the query.
// Core checks the file's kind from its bytes and strips an image's metadata.
import { getRequestHeader, getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute, refuse } from '#kit'
import { receiptLimit, requireClaim, requireItem, requireOwnEditable, uploadReceipt } from '../../../../../../../claims'

const input = z.object({ name: z.string().trim().min(1).max(255) }) // not-policy: core's column limit for a file's name

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', body: 'binary', input }, async (event, { input, unit, actor }) => {
  const claim = await requireClaim(getRouterParam(event, 'id', { decode: true }))
  await requireOwnEditable(actor, claim)
  const item = await requireItem(claim, getRouterParam(event, 'itemId', { decode: true }))
  if (Number(getRequestHeader(event, 'content-length') ?? 0) > await receiptLimit()) refuse('core.files.too-large', 'This file is larger than a receipt may be.', { status: 413, fields: { file: 'too-large' } })
  const body = new Uint8Array(await event.req.arrayBuffer())
  return uploadReceipt(unit, actor, { claim, item }, { name: input.name, bytes: body ? new Uint8Array(body) : new Uint8Array() })
})
