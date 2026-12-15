// GR6: reports an award owes its funder that are past their day.
import { dayInLanguage } from '#kit'
import { reportsDue } from '../../grant-reports'

export default {
  async check() {
    const late = (await reportsDue()).filter(r => r.overdue)
    if (!late.length) return { state: 'ok', sentence: 'No report owed to a funder is overdue.' }
    const what = late.length === 1 ? `The report for ${late[0]!.title} was` : `${late.length} reports owed to funders were due; the oldest, for ${late[0]!.title}, was`
    return { state: 'warning', sentence: `${what} due on ${await dayInLanguage(late[0]!.dueOn)}.`, remedy: 'Send it, or record that the funder waived it, on the grant application.' }
  },
} satisfies { check: () => Promise<{ state: 'ok' | 'warning' | 'failing', sentence: string, remedy?: string }> }
