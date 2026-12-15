// C9 Declarations: newest first, searched by name or postcode; the paper form's wording for those who may enter one.
import { z } from 'zod'
import { can, defineRoute } from '#kit'
import { listDeclarations } from '../../../declaration-records'
import { giftAidOffer } from '../../../giving'

export default defineRoute({ ability: 'fundraising.declaration.view', rateLimit: 'default', input: z.object({ q: z.string().trim().max(120).optional() }).strict() }, async (_event, { input, actor }) => ({ // not-policy: shape bound
  declarations: await listDeclarations(input.q),
  canManage: (await can(actor, 'fundraising.declaration.manage')).allowed,
  canSearch: (await can(actor, 'core.account.search')).allowed,
  offer: await giftAidOffer(),
}))
