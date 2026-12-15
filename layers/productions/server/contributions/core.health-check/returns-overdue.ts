// Part 5: a royalty return past its due date and not yet marked sent.
import { today } from '#kit'
import { addDays } from '../../task-dates'
import { returnsDue } from '../../returns'

export default {
  async check() {
    const late = await returnsDue(addDays(await today(), -1))
    if (!late.length) return { state: 'ok', sentence: 'No royalty return is overdue.' }
    const list = late.map(r => `${r.production} (due ${r.dueOn})`).join('; ')
    return { state: 'warning', sentence: `Royalty returns overdue: ${list}.`, remedy: 'Send each return to the rights holder, then mark it sent on the production\'s licence.', to: '/console/programme/licences' }
  },
} satisfies { check: () => Promise<{ state: 'ok' | 'warning' | 'failing', sentence: string, remedy?: string, to?: string }> }
