// Erasure: a sign-in link sent before the account existed keeps the address and no account, so the
// registry's account match misses it; every token sent to one of the person's addresses goes. So does
// an email waiting to go to one of them with no account: its address and words go, and it is not sent.
import { accountScopeSql } from '#kit/accounts'
import type { ErasureHandler } from '../../points/erasure-handler'

export default {
  async erase(unit, subject) {
    if (subject.emails.length) unit.add({ sql: 'DELETE FROM core_account_tokens WHERE address IN (SELECT value FROM json_each(?))', params: [JSON.stringify(subject.emails)] })
    // Every address on the account, verified or not, as the mentions handler does.
    const addresses = `SELECT value FROM json_each(?1) UNION SELECT address FROM core_account_emails WHERE account_id IN (${accountScopeSql('?2')})`
    const params = [JSON.stringify(subject.emails), subject.accountId ?? '']
    const waiting = `SELECT id FROM core_notifications WHERE account_id IS NULL AND address IN (${addresses})`
    unit.add({ sql: `UPDATE core_notification_deliveries SET state = 'skipped', reason = 'erased', next_attempt_at = NULL WHERE state IN ('queued', 'held', 'sending', 'retrying') AND notification_id IN (${waiting})`, params })
    unit.add({ sql: `UPDATE core_notifications SET address = NULL, payload = NULL, sealed_variables = NULL WHERE id IN (${waiting})`, params })
  },
} satisfies ErasureHandler
