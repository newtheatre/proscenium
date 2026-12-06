// Sends a draft bill to the approvers (IE-19): refused without the supplier's file or with a duplicate number (I-11).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requireBill, submitBill } from '../../../../bills'

export default defineRoute({ ability: 'invoicing.bill.log', rateLimit: 'write', input: z.object({ version: z.number().int().min(0) }).strict() }, async (event, { actor, input, unit }) => {
  const bill = await requireBill(getRouterParam(event, 'id', { decode: true }))
  await submitBill(unit, actor, bill, input.version)
  return { billId: bill.id }
})
