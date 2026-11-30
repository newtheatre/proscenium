// C10 Declaration: one declaration, the gifts it covers, and whether the viewer may end or replace it.
import { getRouterParam } from 'nuxt/server'
import { can, defineRoute } from '#kit'
import { getDeclaration } from '../../../../declaration-records'
import { giftAidOffer } from '../../../../giving'

export default defineRoute({ ability: 'fundraising.declaration.view', record: event => ['fundraising.declaration', getRouterParam(event, 'id', { decode: true })], rateLimit: 'default' }, async (_event, { actor, record }) => ({
  declaration: await getDeclaration(record!.id, (await can(actor, 'fundraising.declaration.manage', ['fundraising.declaration', record!.id])).allowed),
  offer: await giftAidOffer(),
}))
