// EL-15 (N8): one photo per nomination, uploaded by the nominee while nominations are open and checked
// by core. The nominee and officials see it; everyone signed in once it is valid and nominations close.
import { all, can, first, nowMs, refuse, useSetting } from '#kit'
import type { Actor, UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { detachFile, stageUpload } from '#modules/core'
import { requireElection } from './elections'
import type { NominationRow } from './nominations'

export const PHOTO_SLOT = 'elections.candidate-photo'
export const PHOTO_OWNER = 'elections.nomination'
const MEGABYTE = 1024 * 1024 // not-policy: unit of size
const UNDECIDED = ['draft', 'scheduled', 'nominations', 'cancelled']
const LIVE = ['draft', 'awaiting-acceptance', 'awaiting-support', 'submitted', 'valid']

export async function photoLimit(): Promise<number> {
  return (await useSetting('core.files.image-limit') as number) * MEGABYTE
}

async function requireChangeable(nomination: NominationRow): Promise<void> {
  if ((await requireElection(nomination.electionId)).state !== 'nominations') refuse('elections.nomination.closed', 'Nominations are not open.', { status: 409 })
  if (!LIVE.includes(nomination.state)) refuse('elections.nomination.not-live', 'This nomination has already ended.', { status: 409 })
}

async function setAside(unit: UnitView, nominationId: string): Promise<void> {
  const held = await all<{ id: string }>('SELECT id FROM core_files WHERE owner_type = ? AND owner_id = ? AND slot = ? AND state IN (\'pending\', \'ready\')', PHOTO_OWNER, nominationId, PHOTO_SLOT)
  for (const file of held) await detachFile(unit, file.id)
}

/** Stores the nominee's photo, setting aside any earlier one; core checks it before it is served. */
export async function uploadPhoto(unit: UnitView, actor: Actor, nomination: NominationRow, input: { name: string, bytes: Uint8Array }): Promise<{ id: string, state: 'pending' }> {
  await requireChangeable(nomination)
  if (input.bytes.length === 0) refuse('core.files.empty', 'The file is empty.', { status: 422, fields: { file: 'empty' } })
  if (input.bytes.length > await photoLimit()) refuse('core.files.too-large', 'This file is larger than a photo may be.', { status: 413, fields: { file: 'too-large' } })
  await setAside(unit, nomination.id)
  const id = await stageUpload(unit, { ownerType: PHOTO_OWNER, ownerId: nomination.id, slot: PHOTO_SLOT, name: input.name, bytes: input.bytes, by: actor.accountId ?? null })
  return { id, state: 'pending' }
}

export async function removePhoto(unit: UnitView, nomination: NominationRow): Promise<void> {
  await requireChangeable(nomination)
  await setAside(unit, nomination.id)
}

/** N8: the nominee, an official who may view the election, or anyone signed in once valid and nominations have closed. */
export async function mayReadPhoto(actor: Actor, nominationId: string): Promise<boolean> {
  const row = await first<{ electionId: string, state: string, electionState: string, mine: number }>(`SELECT c.election_id AS electionId, n.state, e.state AS electionState,
      n.account_id IN (${accountScopeSql('?2')}) AS mine
    FROM elections_nominations n JOIN elections_contests c ON c.id = n.contest_id JOIN elections_elections e ON e.id = c.election_id WHERE n.id = ?1`, nominationId, actor.accountId ?? '')
  if (!row) return false
  if (row.mine || (row.state === 'valid' && !UNDECIDED.includes(row.electionState))) return true
  return (await can(actor, 'elections.election.view', ['elections.election', row.electionId])).allowed
}

/** The ready photo of each nomination the subquery selects, as a served path. */
export async function photosOf(nominationIdsSql: string, ...params: unknown[]): Promise<Map<string, string>> {
  const files = await all<{ ownerId: string, id: string }>(`SELECT owner_id AS ownerId, id FROM core_files WHERE owner_type = '${PHOTO_OWNER}' AND slot = '${PHOTO_SLOT}'
    AND state = 'ready' AND owner_id IN (${nominationIdsSql}) ORDER BY created_at`, ...params)
  return new Map(files.map(f => [f.ownerId, `/files/${f.id}`]))
}

/** Erasure: the person's candidate photos go at once; the next files sweep removes the bytes. */
export async function erasePhotos(unit: UnitView, subject: { accountId?: string }): Promise<void> {
  if (!subject.accountId) return
  const at = nowMs()
  unit.add({
    sql: `UPDATE core_files SET state = 'deleted', deleted_at = ?1, purge_after = ?1 WHERE owner_type = '${PHOTO_OWNER}' AND slot = '${PHOTO_SLOT}' AND state IN ('pending', 'ready', 'rejected')
            AND owner_id IN (SELECT id FROM elections_nominations WHERE account_id IN (${accountScopeSql('?2')}))`,
    params: [at, subject.accountId],
  })
}
