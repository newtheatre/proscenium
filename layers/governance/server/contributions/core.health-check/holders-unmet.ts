// GV-20: holders in office who no longer meet what their post requires, such as a lapsed membership.
// They keep the term (part 3, "Requirements later in the term"); staff decide.
import { unmetHolders } from '../../health'

export default {
  async check() {
    const n = await unmetHolders()
    if (!n) return { state: 'ok', sentence: 'Every post holder meets what their post requires.' }
    return { state: 'warning', sentence: `${n === 1 ? 'One post holder no longer meets' : `${n} post holders no longer meet`} what their post requires.`, remedy: 'Open each post and decide whether the term should end.', to: '/console/governance' }
  },
} satisfies { check: () => Promise<{ state: 'ok' | 'warning' | 'failing', sentence: string, remedy?: string, to?: string }> }
