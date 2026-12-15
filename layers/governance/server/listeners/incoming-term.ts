// H3, H4: a term recorded as the post's next live term makes its holder the pack's incoming one; if
// the pack is already ready, they are told now rather than when it was marked ready.
import { defineListener, first, nowMs } from '#kit'
import { isNextTerm, PACK } from '../handover/packs'
import type { PackRow } from '../handover/packs'
import { tellIncoming } from '../handover/write'

export default defineListener(async (event, unit) => {
  const { termId, postId, startsOn } = event.payload as { termId: string, postId: string, startsOn: string }
  const pack = await first<PackRow>(`${PACK} WHERE h.post_id = ? AND h.year_from <= ? AND h.state != 'received' ORDER BY h.year_from DESC LIMIT 1`, postId, startsOn)
  // A pack keeps a live incoming term it has; one recorded in error, ended or further off gives way.
  if (!pack || !await isNextTerm(pack, termId) || await isNextTerm(pack, pack.incomingTermId)) return
  unit.add({ sql: 'UPDATE governance_handover_packs SET incoming_term_id = ?, updated_at = ? WHERE id = ? AND incoming_term_id IS ?', params: [termId, nowMs(), pack.id, pack.incomingTermId] })
  unit.audit({ action: 'update', record: ['governance.handover-pack', pack.id], detail: { incomingTermId: termId } })
  const holder = await first<{ id: string }>('SELECT account_id AS id FROM governance_terms WHERE id = ?', termId)
  if (pack.state === 'ready' && holder) await tellIncoming(unit, pack, holder.id)
})
