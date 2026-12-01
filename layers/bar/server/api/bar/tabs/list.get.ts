// Bar tabs (S17): every tab, filtered by kind, state, outlet, the day it opened and a name, or "Owed".
import { defineRoute } from '#kit'
import { outlets } from '../../../catalogue'
import { listTabs, tabFilters } from '../../../tab-records'

export default defineRoute({ ability: 'bar.tab.view', rateLimit: 'default', input: tabFilters }, async (_event, { input }) => ({
  rows: await listTabs(input),
  outlets: (await outlets()).filter(o => o.kind !== 'desk').map(o => ({ id: o.id, name: o.name })),
}))
