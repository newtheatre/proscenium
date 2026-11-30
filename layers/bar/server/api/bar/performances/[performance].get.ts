// The Bar tab on a performance (BAR-45): what its openings took by outlet, less refunds, the top
// sellers and the refusals, for whoever may read the bar's reports for the show.
import { getRouterParam } from 'h3'
import { defineRoute, useSetting } from '#kit'
import { openingsOf, refusalsAt, takingsByOutlet, topSellers } from '../../../performances'

export default defineRoute({
  ability: 'bar.report.view',
  record: event => ['core.performance', getRouterParam(event, 'performance')],
  rateLimit: 'default',
}, async (_event, { record }) => {
  const id = record!.id
  const [outlets, top, openings, refusals] = await Promise.all([takingsByOutlet(id), topSellers(id), openingsOf(id), refusalsAt(id)])
  return { currency: outlets[0]?.currency ?? await useSetting('core.locale.currency') as string, outlets, top, openings, refusals }
})
