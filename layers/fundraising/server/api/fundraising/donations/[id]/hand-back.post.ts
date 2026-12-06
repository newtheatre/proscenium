// Records a recorded gift handed back by bank transfer or cheque (FR-18): Payments pays it out.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { giftFor } from '../../../../corrections'
import { handBack, handBackFields } from '../../../../hand-back'

export default defineRoute({
  ability: 'fundraising.donation.refund',
  record: event => ['fundraising.donation', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: handBackFields,
}, async (_event, { input, record, unit }) => ({ disbursementId: await handBack(unit.view(), await giftFor(record!.id), input) }))
