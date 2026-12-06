// Makes a batch of single-use codes for a code promotion, such as one per flyer.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { batchInput, makeBatch } from '../../../../batches'

export default defineRoute({
  ability: 'promotions.promotion.manage',
  record: event => ['promotions.promotion', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: batchInput,
}, async (_event, { input, unit, record }) => ({ batchId: await makeBatch(unit.view(), record!.id!, input), count: input.count }))
