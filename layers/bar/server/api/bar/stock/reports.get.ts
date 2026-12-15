// Stock reports (S14, BAR-43) for a range of operating days, this month until one is chosen, and one
// location or all: on hand now, movement, wastage and the counts approved in the range.
import { z } from 'zod'
import { all, defineRoute, useSetting } from '#kit'
import { checkReportDays, REPORT_DAYS, reportDays } from '../../../report-days'
import { movement, onHand, variance, wastage } from '../../../stock-reports'

export default defineRoute({
  ability: 'bar.stock.view',
  rateLimit: 'default',
  input: z.object({ ...REPORT_DAYS, location: z.string().min(1).max(64).optional() }).superRefine(checkReportDays), // not-policy: an id's length
}, async (_event, { input }) => {
  const { from, to, start, end } = await reportDays(input)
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
