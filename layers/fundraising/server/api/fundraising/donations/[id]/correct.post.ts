// Moves a received gift to another fund or campaign, with its money (FR-19, D7).
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { correctGift, correction, giftFor } from '../../../../corrections'

export default defineRoute({
  ability: 'fundraising.donation.correct',
  record: event => ['fundraising.donation', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: correction,
}, async (_event, { input, actor, record, unit }) => {
  await correctGift(unit.view(), actor, await giftFor(record!.id), input)
  return { donationId: record!.id }
})
