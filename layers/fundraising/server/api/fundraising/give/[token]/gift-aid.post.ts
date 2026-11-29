// G6 from the thanks page (P4): the donor adds Gift Aid to the gift the page's link opens.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { declarationFields } from '../../../../declarations'
import { addGiftAidByThanks } from '../../../../giving'

export default defineRoute({ public: true, tokens: ['token'], rateLimit: 'presented-value', input: declarationFields }, async (event, { input, unit }) => {
  await addGiftAidByThanks(unit.view(), getRouterParam(event, 'token', { decode: true })!, input)
  return { added: true }
})
