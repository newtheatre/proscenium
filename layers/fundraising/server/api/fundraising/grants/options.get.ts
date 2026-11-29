// What an application's form offers: the funds an award may be credited to.
import { all, defineRoute } from '#kit'

export default defineRoute({ ability: 'fundraising.grant.manage', rateLimit: 'default' }, async () => ({
  funds: await all<{ id: string, name: string }>("SELECT id, name FROM fundraising_funds WHERE state = 'active' ORDER BY is_default DESC, sort, name"),
}))
