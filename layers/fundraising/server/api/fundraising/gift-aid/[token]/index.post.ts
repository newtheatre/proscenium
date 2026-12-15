// Add Gift Aid (P5, FR-22): the declaration, made once; the link is used up.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { declarationFields } from '../../../../declarations'
import { addGiftAidByLink } from '../../../../gift-aid-link'

export default defineRoute({ public: true, tokens: ['token'], rateLimit: 'presented-value', input: declarationFields }, async (event, { input, unit }) => {
  await addGiftAidByLink(unit.view(), getRouterParam(event, 'token')!, input)
  return { added: true }
})
