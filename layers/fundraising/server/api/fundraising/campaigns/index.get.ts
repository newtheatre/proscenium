// C5 Campaigns: the campaigns the viewer manages, open first, with raised against target, and the
// funds a campaign may use. A manager for one production sees only that production's (part 7).
import { all, defineRoute } from '#kit'
import { campaignsManagedBy } from '../../../campaign-access'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (_event, { actor }) => ({
  campaigns: await campaignsManagedBy(actor),
  funds: await all<{ id: string, name: string }>("SELECT id, name FROM fundraising_funds WHERE state = 'active' ORDER BY is_default DESC, sort, name"),
}))
