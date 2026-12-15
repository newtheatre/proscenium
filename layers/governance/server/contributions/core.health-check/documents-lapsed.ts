// GV-20: documents in force whose review date has passed without a sign-off.
import { documentsByKind } from '../../health'

export default {
  async check() {
    const n = (await documentsByKind('lapsed')).reduce((sum, k) => sum + k.n, 0)
    if (!n) return { state: 'ok', sentence: 'Every document in the register has been reviewed in time.' }
    return { state: 'warning', sentence: `${n === 1 ? 'One document has' : `${n} documents have`} lapsed.`, remedy: 'Open Documents and sign each one off again, or retire it.', to: '/console/governance/documents' }
  },
} satisfies { check: () => Promise<{ state: 'ok' | 'warning' | 'failing', sentence: string, remedy?: string, to?: string }> }
