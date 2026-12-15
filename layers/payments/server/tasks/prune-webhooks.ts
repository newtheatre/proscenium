// Deletes webhook receipts older than payments.retention.webhooks. Only ids and types were kept.
import { defineTask, nowMs, SECOND, useSetting } from '#kit'

export default defineTask(async (unit) => {
  const keep = await useSetting('payments.retention.webhooks') as number
  unit.add({ sql: 'DELETE FROM payments_webhook_events WHERE received_at < ?', params: [nowMs() - keep * SECOND] })
})
