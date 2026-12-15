// Refuses to publish a production whose title begins "Unlicensed"; lets every other change through.
import { first } from '#kit'
import type { ChangeGuard } from '#modules/core'

export default {
  async check(change) {
    if (change.kind !== 'publish' || change.record.type !== 'core.production') return { allowed: true }
    const row = await first<{ title: string }>('SELECT title FROM core_productions WHERE id = ?', change.record.id)
    return row?.title.startsWith('Unlicensed') ? { allowed: false, code: 'gatekeep.unlicensed', reason: `${row.title} has no licence yet.` } : { allowed: true }
  },
} satisfies ChangeGuard
