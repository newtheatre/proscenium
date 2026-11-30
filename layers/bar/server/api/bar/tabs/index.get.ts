// The floating tabs open at an outlet, for the till's bar panel (BAR-24), and whether this seller may open and add to them.
import { z } from 'zod'
import { can, defineRoute, useSetting } from '#kit'
import { tabsAt } from '../../../tabs'

export default defineRoute({
  ability: 'bar.sale.sell',
  rateLimit: 'default',
  input: z.object({ outlet: z.string().min(1).max(64) }), // not-policy: an id's length
}, async (_event, { input, actor }) => {
  if (!await useSetting('bar.tabs.enabled')) return { enabled: false, mayOpen: false, tabs: [] }
  const mayOpen = (await can(actor, 'bar.tab.open', ['bar.outlet', input.outlet])).allowed
  return { enabled: true, mayOpen, tabs: mayOpen ? await tabsAt(input.outlet) : [] }
})
