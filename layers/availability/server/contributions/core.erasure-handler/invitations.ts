// Erasure (part 2): an invitation to a meeting still to come goes with the person; one to a meeting
// that has ended stays, its account the tombstone, so the meeting's counts stay true.
import { nowMs, type UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'

export default {
  async erase(unit: UnitView, subject: { accountId?: string }) {
    if (!subject.accountId) return
    unit.add({
      sql: `DELETE FROM availability_meeting_invitees WHERE account_id IN (${accountScopeSql('?2')})
        AND meeting_id IN (SELECT id FROM availability_meetings WHERE ends_at > ?1)`,
      params: [nowMs(), subject.accountId],
    })
  },
}
