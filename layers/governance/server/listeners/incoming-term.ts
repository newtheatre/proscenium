// H3, H4: a term recorded for the year a pack hands over into makes its holder the incoming one; if
// the pack is already ready, they are told now rather than when it was marked ready.
import { defineListener, first, nowMs } from '#kit'
import { PACK } from '../handover/packs'
import type { PackRow } from '../handover/packs'
import { tellIncoming } from '../handover/write'

export default defineListener(async (event, unit) => {
  const { termId, postId, startsOn } = event.payload as { termId: string, postId: string, startsOn: string }
  const pack = await first<PackRow>(`${PACK} WHERE h.post_id = ? AND h.year_from <= ? AND h.incoming_term_id IS NULL AND h.state != 'received' ORDER BY h.year_from DESC LIMIT 1`, postId, startsOn)
  if (!pack) return
  unit.add({ sql: 'UPDATE governance_handover_packs SET incoming_term_id = ?, updated_at = ? WHERE id = ? AND incoming_term_id IS NULL', params: [termId, nowMs(), pack.id] })
  unit.audit({ action: 'update', record: ['governance.handover-pack', pack.id], detail: { incomingTermId: termId } })
  const holder = await first<{ id: string }>('SELECT account_id AS id FROM governance_terms WHERE id = ?', termId)
  if (pack.state === 'ready' && holder) await tellIncoming(unit, pack, holder.id)
})
