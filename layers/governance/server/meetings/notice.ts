// M2: an agenda goes out a notice period before the meeting; sending it later asks for a reason.
import { nowMs, useSetting } from '#kit'
import type { MeetingRow } from '../../shared/governance'

const SECOND = 1000 // not-policy: settings are whole seconds
const DAY = 86_400 // not-policy: seconds in a day

/** Whether sending now is inside the notice period, and how long that period is in days. */
export async function lateness(meeting: Pick<MeetingRow, 'startsAt'>): Promise<{ late: boolean, days: number }> {
  const notice = await useSetting('governance.meetings.agenda-notice') as number
  return { late: meeting.startsAt - nowMs() < notice * SECOND, days: Math.round(notice / DAY) }
}
