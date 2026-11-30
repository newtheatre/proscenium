// C3 Donation: one gift, and what the viewer may do to it.
import { getRouterParam } from 'nuxt/server'
import { can, defineRoute } from '#kit'
import { getDonation } from '../../../../donations'

export default defineRoute({ ability: 'fundraising.donation.view', record: event => ['fundraising.donation', getRouterParam(event, 'id', { decode: true })], rateLimit: 'default' }, async (event, { actor }) => {
  const donation = await getDonation(getRouterParam(event, 'id', { decode: true })!)
  const record = ['fundraising.donation', donation.id] as const
  return {
    donation,
    can: {
      refund: (await can(actor, 'fundraising.donation.refund', record)).allowed,
      correct: (await can(actor, 'fundraising.donation.correct', record)).allowed,
    },
  }
})
