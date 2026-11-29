// Where a gift may be moved to (FR-19): active funds, and campaigns that are open or closed.
import { getRouterParam } from 'nuxt/server'
import { all, defineRoute } from '#kit'

export default defineRoute({ ability: 'fundraising.donation.correct', record: event => ['fundraising.donation', getRouterParam(event, 'id', { decode: true })], rateLimit: 'default' }, async () => ({
  funds: await all<{ id: string, name: string, restricted: number }>("SELECT id, name, restricted FROM fundraising_funds WHERE state = 'active' ORDER BY is_default DESC, sort, name"),
  campaigns: await all<{ id: string, title: string, fund: string }>(
    "SELECT c.id, c.title, f.name AS fund FROM fundraising_campaigns c JOIN fundraising_funds f ON f.id = c.fund_id WHERE c.state IN ('open', 'closed') ORDER BY c.state = 'closed', c.opens_at DESC"),
}))
