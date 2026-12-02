// FR-24: a signed paper form's scan. A declaration never changes once made, so the scan is uploaded
// first, under the id the new declaration will take, and attached in the unit that enters the form.
// Core checks the file; a scan never attached is removed after a day. Erased, the scan goes too.
import { first, newId, nowMs, refuse, useSetting, type Actor, type UnitView } from '#kit'
import { attachFile, discardFiles, stageUpload } from '#modules/core'

export const SCAN_SLOT = 'fundraising.declaration-scan'
const OWNER = 'fundraising.declaration'
const MEGABYTE = 1024 * 1024 // not-policy: unit of size
const UNUSED_AFTER = 86_400_000 // not-policy: a scan is attached while its form is open; a day is long past that

export async function scanLimit(): Promise<number> {
  return (await useSetting('core.files.document-limit') as number) * MEGABYTE
}

/** Stores a scan for a form not yet entered, under the id its declaration will take. */
export async function uploadScan(unit: UnitView, actor: Actor, input: { name: string, bytes: Uint8Array }): Promise<{ fileId: string, declarationId: string, state: 'pending' }> {
  if (input.bytes.length === 0) refuse('core.files.empty', 'The file is empty.', { status: 422, fields: { file: 'empty' } }) // not-policy: HTTP status
  if (input.bytes.length > await scanLimit()) refuse('core.files.too-large', 'This file is larger than a scan may be.', { status: 413, fields: { file: 'too-large' } }) // not-policy: HTTP status
  const declarationId = newId('gdc')
  const fileId = await stageUpload(unit, { ownerType: OWNER, ownerId: declarationId, slot: SCAN_SLOT, name: input.name, bytes: input.bytes, by: actor.accountId ?? null })
  return { fileId, declarationId, state: 'pending' }
}

/** Attaches the scan uploaded for the declaration about to be made, by the person entering it. */
export async function attachScan(unit: UnitView, actor: Actor, scan: { declarationId: string, fileId: string }): Promise<void> {
  const row = await first<{ by: string | null }>('SELECT uploaded_by AS by FROM core_files WHERE id = ? AND owner_type = ? AND owner_id = ? AND slot = ?', scan.fileId, OWNER, scan.declarationId, SCAN_SLOT)
  const used = await first('SELECT 1 FROM fundraising_declarations WHERE id = ?', scan.declarationId)
  if (!row || row.by !== actor.accountId || used) refuse('core.files.not-found', 'There is no such scan to attach.', { status: 404, fields: { scan: 'core.files.not-found' } }) // not-policy: HTTP status
  await attachFile(unit, scan.fileId, { slot: SCAN_SLOT, ownerType: OWNER, ownerId: scan.declarationId })
}

/** Removes the scans of the declarations `ids` selects (its parameters numbered from ?1), as they are anonymised. */
export function discardScans(unit: UnitView, ids: { sql: string, params: unknown[] }): void {
  discardFiles(unit, { ownerType: OWNER, slot: SCAN_SLOT, owners: ids })
}

/** Daily: scans uploaded for a form that was never entered. */
export function sweepUnusedScans(unit: UnitView): void {
  discardFiles(unit, { ownerType: OWNER, slot: SCAN_SLOT, owners: { sql: 'SELECT id FROM fundraising_declarations', except: true }, unattachedBefore: nowMs() - UNUSED_AFTER })
}
