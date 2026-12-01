// REP-28: the person comes off every schedule's recipients, and a schedule left with nobody pauses.
import type { UnitView } from '#kit'
import { leaveSchedules } from '../../schedules'

export default {
  async erase(unit: UnitView, subject: { accountId?: string, emails: string[] }) {
    if (subject.accountId) await leaveSchedules(unit, subject.accountId)
  },
}
