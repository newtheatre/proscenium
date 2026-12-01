// REP-28: the person comes off every schedule's recipients, and a schedule left with nobody pauses.
import type { ErasureHandler } from '#modules/core'
import { leaveSchedules } from '../../schedules'

export default {
  async erase(unit, subject) {
    if (subject.accountId) await leaveSchedules(unit, subject.accountId)
  },
} satisfies ErasureHandler
