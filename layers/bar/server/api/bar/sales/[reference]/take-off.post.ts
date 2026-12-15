// Takes a sale off an open bar tab (BAR-25): void, with its stock back.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute, first, refuse } from '#kit'
import { takeOff } from '../../../../tabs'

export default defineRoute({ ability: 'bar.sale.void-any', rateLimit: 'write', input: z.object({}).strict() }, async (event, { unit }) => {
  const sale = await first<{ id: string }>('SELECT id FROM bar_sales WHERE reference = ?', getRouterParam(event, 'reference')!)
  if (!sale) refuse('core.not-found', 'There is no such bar sale.', { status: 404 })
  await takeOff(unit, sale!.id)
  return { ok: true }
})
