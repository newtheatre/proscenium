// C-66: a meeting holds those expected at it, from the agenda going out, unless they sent apologies.
// Cancelling frees them at once, since only live meetings are read.
import type { PersonBusy } from '#modules/core'
import { meetingBusy } from '../../meetings/calendar'

export default {
  async busy({ accountIds, from, to }) {
    const rows = await meetingBusy(accountIds, from, to)
    return rows.map(r => ({ accountId: r.accountId, kind: 'meeting', from: Math.max(r.from, from), to: Math.min(r.to, to), firm: true, labelKey: 'governance.person-busy.meeting', record: { type: 'governance.meeting', id: r.meetingId } }))
  },
} satisfies PersonBusy
