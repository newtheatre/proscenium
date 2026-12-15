// Notices' line on core's confirmation of a change (COM-23): a notice about a performance being
// cancelled, rescheduled or moved still goes out as written, so the person changing it is told.
import { first, wordsFrom } from '#kit'
import type { ChangeImpact } from '#modules/core'
import catalogue from '../../../i18n/en-GB.json'

const say = wordsFrom(catalogue)
const KINDS = new Set(['cancel', 'reschedule', 'move'])

export default {
  async impact(change) {
    if (change.record.type !== 'core.performance' || !KINDS.has(change.kind)) return []
    const row = await first<{ n: number }>(`SELECT count(*) AS n FROM communications_campaigns
      WHERE about_type = 'core.performance' AND about_id = ? AND state IN ('scheduled', 'preparing', 'sending', 'paused')`, change.record.id)
    return row?.n ? [say('communications.impact.notices', { count: row.n })] : []
  },
} satisfies ChangeImpact
