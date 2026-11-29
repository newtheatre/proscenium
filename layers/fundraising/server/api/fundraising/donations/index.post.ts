// C4 Record a gift: a cheque, a bank transfer or a gift made elsewhere, received at once (FR-16).
import { defineRoute } from '#kit'
import { recordFields, recordGift } from '../../../recording'

export default defineRoute({ ability: 'fundraising.donation.record', rateLimit: 'write', idempotent: true, input: recordFields }, async (_event, { input, actor, unit }) =>
  recordGift(unit.view(), actor, input))
