// Asks Payments to refund some or all of an online gift (FR-18, D6); Payments' own rule decides
// whether a second person must approve it. The ticket it rode with, if any, is untouched.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { askRefund, giftFor } from '../../../../corrections'

export default defineRoute({
  ability: 'fundraising.donation.refund',
  record: event => ['fundraising.donation', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({ amountMinor: z.number().int().min(1) }).strict(),
}, async (_event, { input, actor, record, unit }) => askRefund(unit.view(), actor, await giftFor(record!.id), input.amountMinor))
