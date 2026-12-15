// Files on a grant application (FR-49): the funder's guidance, the bid sent, the award letter. Core
// checks each upload; the application lists them and whoever may see it may read them (GR7).
import { all, first, refuse, useSetting, type Actor, type UnitView } from '#kit'
import { detachFile, discardFiles, stageUpload } from '#modules/core'
import type { Grant } from './grants'

export const GRANT_FILE_SLOT = 'fundraising.grant-file'
const OWNER = 'fundraising.grant'
const MEGABYTE = 1024 * 1024 // not-policy: unit of size
const MOST_FILES = 20 // not-policy: one application's bound on files

export interface GrantFile { id: string, name: string | null, state: 'pending' | 'ready' | 'rejected', mediaType: string }

export async function grantFileLimit(): Promise<number> {
  return (await useSetting('core.files.document-limit') as number) * MEGABYTE
}

export function filesOf(grantId: string): Promise<GrantFile[]> {
  return all<GrantFile>(`SELECT id, original_name AS name, state, media_type AS mediaType FROM core_files
    WHERE owner_type = ? AND owner_id = ? AND slot = ? AND state IN ('pending', 'ready', 'rejected') ORDER BY created_at`, OWNER, grantId, GRANT_FILE_SLOT)
}

/** Stores a file on the application, pending until Core has checked it. */
export async function uploadGrantFile(unit: UnitView, actor: Actor, g: Grant, input: { name: string, bytes: Uint8Array }): Promise<{ id: string, state: 'pending' }> {
  if (input.bytes.length === 0) refuse('core.files.empty', 'The file is empty.', { status: 422, fields: { file: 'empty' } }) // not-policy: HTTP status
  if (input.bytes.length > await grantFileLimit()) refuse('core.files.too-large', 'This file is larger than an application\'s file may be.', { status: 413, fields: { file: 'too-large' } }) // not-policy: HTTP status
  if ((await filesOf(g.id)).filter(f => f.state !== 'rejected').length >= MOST_FILES)
    refuse('fundraising.grant.files-full', 'An application holds at most twenty files.', { status: 422, fields: { file: 'fundraising.grant.files-full' }, remedy: 'Remove one it no longer needs.' }) // not-policy: HTTP status
  const id = await stageUpload(unit, { ownerType: OWNER, ownerId: g.id, slot: GRANT_FILE_SLOT, name: input.name, bytes: input.bytes, by: actor.accountId ?? null })
  unit.audit({ action: 'update', record: ['fundraising.grant', g.id], detail: { fileAdded: id } })
  return { id, state: 'pending' }
}

/** Removes a file: a checked one can be put back while core.files.deleted-retention lasts, one not yet checked or refused cannot. */
export async function removeGrantFile(unit: UnitView, g: Grant, fileId: string): Promise<{ restorable: boolean }> {
  const file = (await filesOf(g.id)).find(f => f.id === fileId) ?? refuse('core.not-found', 'There is no such file on this application.', { status: 404 }) // not-policy: HTTP status
  const restorable = file.state === 'ready'
  if (restorable) await detachFile(unit, fileId)
  else {
    discardFiles(unit, { ownerType: OWNER, owners: { sql: '?1', params: [g.id] }, id: fileId })
      .expect(1, { code: 'fundraising.grant.changed', reason: 'This application changed while you were looking at it.' })
  }
  unit.audit({ action: 'update', record: ['fundraising.grant', g.id], detail: { fileRemoved: fileId } })
  return { restorable }
}

/** With the contact, a finished application's files go once its retention has passed. */
export async function sweepGrantFiles(unit: UnitView, past: string, params: unknown[]): Promise<void> {
  const owners = `SELECT id FROM fundraising_grant_applications WHERE ${past}`
  const count = (await first<{ n: number }>(`SELECT count(*) AS n FROM core_files WHERE owner_type = '${OWNER}' AND slot = '${GRANT_FILE_SLOT}' AND state IN ('pending', 'ready', 'rejected') AND owner_id IN (${owners})`, ...params))?.n ?? 0
  if (!count) return
  discardFiles(unit, { ownerType: OWNER, slot: GRANT_FILE_SLOT, owners: { sql: owners, params } })
  unit.audit({ action: 'erase', detail: { grantFiles: count } })
}
