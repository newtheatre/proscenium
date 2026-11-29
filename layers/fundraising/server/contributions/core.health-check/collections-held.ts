// SD8: cash collected for another charity still held past the notice.
import { heldTooLong } from '../../collections'
import { dayWords } from '../../words'

export default {
  async check() {
    const held = await heldTooLong()
    if (!held.count) return { state: 'ok', sentence: 'No collection for another charity has been held too long.' }
    const what = held.count === 1 ? 'One collection for another charity has' : `${held.count} collections for other charities have`
    return { state: 'warning', sentence: `${what} not been handed over; the oldest was collected on ${await dayWords(held.oldest!)}.`, remedy: 'Hand the money to the charity and record the day on Collections.' }
  },
} satisfies { check: () => Promise<{ state: 'ok' | 'warning' | 'failing', sentence: string, remedy?: string }> }
