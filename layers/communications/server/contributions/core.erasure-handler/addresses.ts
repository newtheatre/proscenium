// Erasure (part 2): the registry finds rows by account; rows keyed to one of the person's verified
// addresses have no account, so they are found by address here. Consent records stay as a count.
import { ERASED } from '#kit/db'
import type { UnitView } from '#kit'

const byAddress = 'account_id IS NULL AND email IN (SELECT value FROM json_each(?1))'

export default {
  async erase(unit: UnitView, subject: { accountId?: string, emails: string[] }) {
    if (!subject.emails.length) return
    const emails = JSON.stringify(subject.emails.map(e => e.toLowerCase()))
    unit.add({ sql: `DELETE FROM communications_subscriptions WHERE ${byAddress}`, params: [emails] })
    unit.add({ sql: `UPDATE communications_consent_records SET email = NULL, statement = CASE WHEN statement IS NULL THEN NULL ELSE '${ERASED.redact}' END WHERE ${byAddress}`, params: [emails] })
    unit.add({ sql: `UPDATE communications_campaign_recipients SET email = NULL WHERE ${byAddress}`, params: [emails] })
  },
}
