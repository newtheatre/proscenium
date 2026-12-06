// Recalls a parked bar sale to the till, once (BAR-15). Anyone selling at its outlet may.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { recallSale } from '../../../../parking'

export default defineRoute({
  ability: 'bar.sale.sell',
  rateLimit: 'write',
  idempotent: true,
  input: z.object({}).strict(),
}, async (event, { unit }) => await recallSale(unit, getRouterParam(event, 'id', { decode: true })!))
