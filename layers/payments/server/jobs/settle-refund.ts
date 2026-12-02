// Posts a succeeded refund's entries that waited for the module that sold it to be switched on again.
import { defineJob } from '#kit'
import { settleRefund } from '../refunds'

export default defineJob<{ refundId: string }>(async (payload, unit, job) => {
  if (await settleRefund(unit, payload.refundId) === 'waiting') job.defer('payments.refund.owner-off')
})
