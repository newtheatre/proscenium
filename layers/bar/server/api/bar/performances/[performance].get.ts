// The Bar tab on a performance (BAR-45): what its openings took by outlet, less refunds, the top
// sellers and the refusals, for whoever may read the bar's reports for the show.
import { getRouterParam } from 'nuxt/server'
import { defineRoute, useSetting } from '#kit'
import { openingsOf, refusals, takingsByOutlet, topSellers } from '../../../takings'

export default defineRoute({
  ability: 'bar.report.view',
  record: event => ['core.performance', getRouterParam(event, 'performance', { decode: true })],
  rateLimit: 'default',
}, async (_event, { record }) => {
  const scope = { performance: record!.id }
  const [outlets, top, openings, refused] = await Promise.all([takingsByOutlet(scope), topSellers(scope), openingsOf(record!.id), refusals(scope)])
  return { currency: outlets[0]?.currency ?? await useSetting('core.locale.currency') as string, outlets, top, openings, refusals: refused }
})
