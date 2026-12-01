// The floating tabs open at an outlet, for the till's bar panel (BAR-24), and whether this seller may
// open and add to them. Any seller there may settle one (BAR-25), so the tabs are listed to them all.
import { z } from 'zod'
import { can, defineRoute, first, useSetting } from '#kit'
import { tabsAt } from '../../../tabs'

export default defineRoute({
  ability: 'bar.sale.sell',
  rateLimit: 'default',
  input: z.object({ outlet: z.string().min(1).max(64) }), // not-policy: an id's length
}, async (_event, { input, actor }) => {
  // Tabs are kept at a bar till, never at the box office desk.
  const desk = await first('SELECT 1 FROM bar_outlets WHERE id = ? AND kind = \'desk\'', input.outlet)
  if (desk || !await useSetting('bar.tabs.enabled')) return { enabled: false, mayOpen: false, mayPick: false, tabs: [] }
  const mayOpen = (await can(actor, 'bar.tab.open', ['bar.outlet', input.outlet])).allowed
  // Starting a holder's staff tab picks the person with the core's picker, which needs its own ability.
  const mayPick = mayOpen && (await can(actor, 'core.account.search')).allowed
  return { enabled: true, mayOpen, mayPick, tabs: await tabsAt(input.outlet) }
})
