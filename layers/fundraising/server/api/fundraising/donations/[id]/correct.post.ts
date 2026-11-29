// Moves a received gift to another fund or campaign, with its money (FR-19, D7).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { correctGift, correction, giftFor } from '../../../../corrections'

export default defineRoute({
  ability: 'fundraising.donation.correct',
  record: event => ['fundraising.donation', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: correction,
}, async (_event, { input, actor, record, unit }) => {
  await correctGift(unit.view(), actor, await giftFor(record!.id), input)
  return { donationId: record!.id }
})
