// A handover pack's attachments: served to whoever may open the pack (its holders and whoever manages handover).
import type { FileAccess } from '#modules/core'
import { first } from '#kit'
import { PACK, packAccess, type PackRow } from '../../handover/packs'

export default {
  async canRead(actor, record) {
    const pack = await first<PackRow>(`${PACK} WHERE h.id = ?`, record.id)
    return !!pack && (await packAccess(actor, pack)).read
  },
} satisfies FileAccess
