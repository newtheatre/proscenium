// Adds a photo or a document to an item (INV-10). The body is the file's bytes; its kind and name come in the query.
import { getRequestHeader, getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute, refuse } from '#kit'
import { itemCore } from '../../../../../items'
import { itemFileLimit, uploadItemFile } from '../../../../../item-files'
import { ITEM_FILE_KINDS } from '../../../../../../shared/item-files'

const input = z.object({ kind: z.enum(ITEM_FILE_KINDS), name: z.string().trim().min(1).max(255) }) // not-policy: core's column limit for a file's name

export default defineRoute({
  ability: 'inventory.item.edit',
  record: event => ['inventory.item', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  body: 'binary',
  input,
}, async (event, { input, record, unit, actor }) => {
  const item = await itemCore(record!.id)
  if (Number(getRequestHeader(event, 'content-length') ?? 0) > await itemFileLimit(input.kind)) refuse('core.files.too-large', 'This file is larger than this place takes.', { status: 413, fields: { file: 'too-large' } })
  const body = new Uint8Array(await event.req.arrayBuffer())
  return uploadItemFile(unit.view(), actor, item.id, { kind: input.kind, name: input.name, bytes: body ? new Uint8Array(body) : new Uint8Array() })
})
