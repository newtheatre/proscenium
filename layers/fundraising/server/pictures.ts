// A picture on a record (a sponsor's logo, a campaign's image): an uploaded, checked and described file
// put to use in its slot, setting aside the one it replaces; taking it off leaves the file to Core.
import { first, nowMs, type UnitView } from '#kit'
import { attachFile, detachFile, fileUrl } from '#modules/core'

export interface PictureHolder { slot: string, ownerType: string, table: string, column: string }

export async function usePicture(unit: UnitView, holder: PictureHolder, ownerId: string, fileId: string): Promise<void> {
  await attachFile(unit, fileId, { slot: holder.slot, ownerType: holder.ownerType, ownerId })
  unit.add({ sql: `UPDATE ${holder.table} SET ${holder.column} = ?, updated_at = ? WHERE id = ?`, params: [fileId, nowMs(), ownerId] }).expect(1)
}

export async function removePicture(unit: UnitView, holder: PictureHolder, ownerId: string, current: string): Promise<void> {
  await detachFile(unit, current)
  unit.add({ sql: `UPDATE ${holder.table} SET ${holder.column} = NULL, updated_at = ? WHERE id = ? AND ${holder.column} = ?`, params: [nowMs(), ownerId, current] }).expect(1)
}

/** The picture in use, with its description, once Core has checked it. */
export async function pictureOf(fileId: string | null): Promise<{ url: string, alt: string | null } | null> {
  const row = fileId ? await first<{ alt: string | null }>("SELECT alt_text AS alt FROM core_files WHERE id = ? AND state = 'ready'", fileId) : null
  return row ? { url: fileUrl(fileId!), alt: row.alt } : null
}
