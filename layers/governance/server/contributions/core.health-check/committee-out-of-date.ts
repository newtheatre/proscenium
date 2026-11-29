// GV-20, GV-05.3: a listed body with no term of the new committee year once the grace has passed.
import { outOfDateBodies } from '../../health'

const NAMED = 3 // not-policy: how many names a sentence carries

export default {
  async check() {
    const names = await outOfDateBodies()
    if (!names.length) return { state: 'ok', sentence: 'The committee page lists this committee year\'s holders.' }
    const shown = names.slice(0, NAMED)
    const rest = names.length - shown.length
    const list = rest ? `${shown.join(', ')} and ${rest} more` : shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}` : shown[0]
    return { state: 'warning', sentence: `The committee page may be out of date for ${list}.`, remedy: 'Record the new committee year\'s terms.', to: '/console/governance' }
  },
} satisfies { check: () => Promise<{ state: 'ok' | 'warning' | 'failing', sentence: string, remedy?: string, to?: string }> }
