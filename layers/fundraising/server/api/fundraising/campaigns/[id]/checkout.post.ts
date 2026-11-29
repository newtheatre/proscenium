// Makes an open campaign the one checkout gifts go to, or stops it (the setting fundraising.checkout.campaign).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requireCampaign } from '../../../../campaigns'
import { useForCheckout } from '../../../../checkout'

export default defineRoute({ ability: 'fundraising.settings.manage', rateLimit: 'write', input: z.object({ use: z.boolean() }).strict() }, async (event, { unit, input }) => {
  await useForCheckout(unit, await requireCampaign(getRouterParam(event, 'id', { decode: true })!), input.use)
  return { ok: true }
})
