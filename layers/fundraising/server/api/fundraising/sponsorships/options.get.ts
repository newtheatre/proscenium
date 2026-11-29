// What a sponsorship's form offers: seasons it may cover, sponsor levels and kinds of benefit.
import { all, defineRoute } from '#kit'
import { listTerms } from '#modules/core'
import { SPONSOR_LEVELS } from '../../../sponsorships'
import { BENEFIT_KINDS } from '../../../sponsorship-benefits'

const terms = async (key: string) => (await listTerms(key)).map(t => ({ id: t.id, label: t.label }))

export default defineRoute({ ability: 'fundraising.sponsorship.manage', rateLimit: 'default' }, async () => ({
  seasons: await all<{ id: string, name: string }>('SELECT id, name FROM core_seasons ORDER BY starts_on DESC'),
  levels: await terms(SPONSOR_LEVELS),
  benefitKinds: await terms(BENEFIT_KINDS),
}))
