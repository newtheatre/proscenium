// PD-25: hired scripts, scores and other materials past their due-back date and not yet returned.
import { today } from '#kit'
import { addDays } from '../../task-dates'
import { materialsDue } from '../../returns'

export default {
  async check() {
    const late = await materialsDue(addDays(await today(), -1))
    if (!late.length) return { state: 'ok', sentence: 'No hired material is overdue for return.' }
    const list = late.map(m => `${m.description} for ${m.production} (due back ${m.dueOn})`).join('; ')
    return { state: 'warning', sentence: `Hired materials overdue for return: ${list}.`, remedy: 'Return them to the rights holder, then record the return on the production\'s licence.', to: '/console/programme/licences' }
  },
} satisfies { check: () => Promise<{ state: 'ok' | 'warning' | 'failing', sentence: string, remedy?: string, to?: string }> }
