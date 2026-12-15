// The festival map (part 3): one described image in the slot `festival.map`, owned by the festival,
// shown on its home page (FE-11) and to its acts (FE-26). A new map sets the earlier one aside.
import { first, refuse } from '#kit'
import type { UnitView } from '#kit'
import { attachFile, detachFile, fileUrl } from '#modules/core'
import type { FestivalMap } from '../shared/festival'
import type { FestivalRow } from './festivals'

export const MAP_SLOT = 'festival.map'

export async function mapOf(festivalId: string): Promise<FestivalMap | null> {
  const row = await first<{ id: string, alt_text: string | null }>(`SELECT id, alt_text FROM core_files
    WHERE owner_type = 'festival.festival' AND owner_id = ? AND slot = ? AND state = 'ready' AND attached_at IS NOT NULL ORDER BY attached_at DESC LIMIT 1`, festivalId, MAP_SLOT)
  return row ? { id: row.id, url: fileUrl(row.id), altText: row.alt_text } : null
}

export async function useMap(unit: UnitView, festival: FestivalRow, fileId: string): Promise<void> {
  if (festival.state === 'archived') refuse('festival.festival.archived', 'This festival is archived.', { status: 409, remedy: 'Restore it first.' })
  const file = await first<{ alt_text: string | null }>('SELECT alt_text FROM core_files WHERE id = ? AND owner_type = \'festival.festival\' AND owner_id = ? AND slot = ?', fileId, festival.id, MAP_SLOT)
  if (!file) refuse('core.files.not-found', 'There is no such map for this festival.', { status: 404 })
  if (!file!.alt_text?.trim()) refuse('festival.map.undescribed', 'Describe the map before it is used.', { status: 422, fields: { altText: 'Describe the map.' } })
  await attachFile(unit, fileId, { slot: MAP_SLOT, ownerType: 'festival.festival', ownerId: festival.id })
  unit.audit({ action: 'update', record: ['festival.festival', festival.id], detail: { map: fileId } })
}

export async function removeMap(unit: UnitView, festival: FestivalRow): Promise<void> {
  const map = await mapOf(festival.id)
  if (map) await detachFile(unit, map.id)
  unit.audit({ action: 'update', record: ['festival.festival', festival.id], detail: { map: null } })
}
