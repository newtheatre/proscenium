// Erasure: floating tabs kept under the digest of one of the person's addresses carry no account, so
// the bar clears their name and digest itself; the money and the sales stay (BAR-28).
import { nowMs, type UnitView } from '#kit'
import { digestsOf } from '../../tab-history'

export default {
  async erase(unit: UnitView, subject: { accountId?: string, emails: string[] }) {
    if (!subject.emails.length) return
    unit.add({
      sql: `UPDATE bar_tabs SET holder_name = NULL, holder_email = NULL, holder_email_digest = NULL, updated_at = ?
             WHERE kind = 'floating' AND holder_email_digest IN (SELECT value FROM json_each(?))`,
      params: [nowMs(), JSON.stringify(await digestsOf(subject.emails))],
    })
  },
}
