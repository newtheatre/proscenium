// Retires a batch of codes: none of them can be used again.
import { z } from 'zod'
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { retireBatch } from '../../../../../batches'

export default defineRoute({
  ability: 'promotions.promotion.manage',
  record: event => ['promotions.promotion', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({}).strict(),
}, async (event, { unit, record }) => {
  retireBatch(unit.view(), record!.id!, getRouterParam(event, 'batch', { decode: true })!)
  return { ok: true }
})
