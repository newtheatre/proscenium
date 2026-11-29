// What an application's form offers: the funds an award may be credited to, and the companies a funder may be.
import { all, defineRoute } from '#kit'
import { companyChoices } from '../../../sponsors'

export default defineRoute({ ability: 'fundraising.grant.manage', rateLimit: 'default' }, async () => ({
  funds: await all<{ id: string, name: string }>("SELECT id, name FROM fundraising_funds WHERE state = 'active' ORDER BY is_default DESC, sort, name"),
  companies: await companyChoices(),
}))
