// What a new bill line starts on for its supplier (IE-29): the party's default expense account and VAT rate.
import { z } from 'zod'
import { defineRoute } from '#kit'
import { partyModuleOf, partyTerms } from '../../../parties'

export default defineRoute({ ability: 'invoicing.bill.log', rateLimit: 'default', input: z.object({ module: z.string().min(1).max(20), id: z.string().min(1).max(40) }).strict() }, async (_event, { input }) => { // not-policy: id shape bounds
  const terms = await partyTerms(partyModuleOf(input.module), input.id)
  return { defaultAccountId: terms.defaultAccountId, defaultTaxCode: terms.defaultTaxCode }
})
