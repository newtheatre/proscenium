// Stock reports (S14, BAR-43) for a range of operating days, this month until one is chosen, and one
// location or all: on hand now, movement, wastage and the counts approved in the range.
import { z } from 'zod'
import { all, defineRoute, nowMs, useSetting } from '#kit'
import { dayBounds, operatingDayOf } from '#modules/core'
import { movement, onHand, variance, wastage } from '../../../stock-reports'

const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/) // not-policy: a YYYY-MM-DD date

export default defineRoute({
  ability: 'bar.stock.view',
  rateLimit: 'default',
  input: z.object({ from: DAY.optional(), to: DAY.optional(), location: z.string().min(1).max(64).optional() }) // not-policy: an id's length
    .refine(v => !v.from === !v.to, { message: 'Give the first and last day, or neither.', path: ['to'] })
    .refine(v => !v.from || !v.to || v.from <= v.to, { message: 'The range ends before it starts.', path: ['to'] }),
}, async (_event, { input }) => {
  const today = await operatingDayOf(nowMs())
  const from = input.from ?? `${today.slice(0, 8)}01` // not-policy: the first of this month
  const to = input.to ?? today
  const start = (await dayBounds(from)).start
  const end = (await dayBounds(to)).end
  const location = input.location ?? null
  const [held, moved, wasted, counts] = await Promise.all([onHand(location), movement(start, end, location), wastage(start, end, location), variance(start, end, location)])
  return {
    from,
    to,
    currency: await useSetting('core.locale.currency') as string,
    locations: await all<{ id: string, name: string }>('SELECT id, name FROM bar_stock_locations ORDER BY active DESC, lower(name), id'),
    onHand: held,
    movement: moved,
    wastage: wasted,
    variance: counts,
  }
})
