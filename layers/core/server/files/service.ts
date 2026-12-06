// The file service (C-23, C-36): an upload is stored, checked and cleaned in a job, then attached
// to its owner. Nothing is served until it is ready, and the bytes are only reachable through the
// row, at /files/<id>.
import { all, createUnit, first, newId, nowMs, refuse, usePoint, useSetting, files as store } from '#kit'
import type { Actor, UnitView } from '#kit'
import type { SettingKey } from '#kit/registry-types'
import type { FileAccess } from '../points/file-access'
import { clean, MEDIA_TYPES, Rejected, sniff, type FileKind } from './inspect'

export interface FileSlot {
  id: string
  owner: string
  ability: string
  many?: boolean
  accepts: FileKind[]
  limit: SettingKey
  access: 'public' | 'signed_in' | 'record'
  textClass: 'public' | 'internal' | 'personal'
  clean: boolean
  source?: 'upload' | 'server'
}

export interface FileRow {
  id: string
  object_key: string
  owner_type: string
  owner_id: string
  slot: string
  state: 'pending' | 'ready' | 'rejected' | 'deleted'
  access: FileSlot['access']
  media_type: string
  byte_size: number
  width: number | null
  height: number | null
  title: string | null
  alt_text: string | null
  uploaded_by: string | null
  attached_at: number | null
  rejected_reason: string | null
}

const MEGABYTE = 1024 * 1024 // not-policy: unit of size

export async function fileSlot(id: string): Promise<FileSlot | undefined> {
  return (await usePoint<FileSlot>('core.file-slot')).find(s => s.value.id === id)?.value
}

/** The largest upload a slot takes, in bytes. */
export async function slotLimit(slot: FileSlot): Promise<number> {
  return (await useSetting(slot.limit) as number) * MEGABYTE
}

export async function fileRow(id: string): Promise<FileRow | null> {
  return first<FileRow>('SELECT * FROM core_files WHERE id = ?', id)
}

/**
 * A ready file's bytes, for a module that stored the file itself and serves it through its own
 * route (a report's copy, audited as an export). Null once the file is gone or expired.
 */
export async function storedFileBytes(id: string, owner: { type: string, id: string }): Promise<Uint8Array | null> {
  const row = await first<{ object_key: string, expires_at: number | null }>("SELECT object_key, expires_at FROM core_files WHERE id = ? AND owner_type = ? AND owner_id = ? AND state = 'ready'", id, owner.type, owner.id)
  if (!row || (row.expires_at !== null && row.expires_at <= nowMs())) return null
  const object = await store.get(row.object_key)
  return object ? new Uint8Array(await object.arrayBuffer()) : null
}

export function fileUrl(id: string): string {
  return `/files/${id}`
}

export async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>)
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('') // not-policy: hexadecimal
}

/**
 * The job's work: judge the type from the bytes, refuse what the slot does not take, clean what
 * the slot cleans, and store the cleaned bytes in place. Returns the outcome for the job to record.
 */
export async function checkStoredFile(row: FileRow, unit: UnitView): Promise<'ready' | 'rejected'> {
  const reject = async (reason: string) => {
    unit.add({ sql: "UPDATE core_files SET state = 'rejected', rejected_reason = ? WHERE id = ? AND state = 'pending'", params: [reason, row.id] })
    unit.audit({ action: 'update', record: ['core.file', row.id], detail: { rejected: reason } })
    unit.announce('core.file.rejected', { fileId: row.id, reason }, { record: ['core.file', row.id] })
    unit.afterCommit(() => store.delete(row.object_key))
    return 'rejected' as const
  }
  const slot = await fileSlot(row.slot)
  if (!slot) return reject('slot-unavailable')
  const object = await store.get(row.object_key)
  if (!object) return reject('missing')
  const bytes = new Uint8Array(await object.arrayBuffer())
  if (bytes.length > await slotLimit(slot)) return reject('too-large')
  const kind = sniff(bytes)
  if (!kind || !slot.accepts.includes(kind)) return reject('type-not-accepted')
  let cleaned
  try { cleaned = clean(kind, bytes, { clean: slot.clean }) }
  catch (error) {
    if (error instanceof Rejected) return reject(error.reason)
    throw error
  }
  if (cleaned.bytes.length === 0) return reject('damaged')
  // Stored before the row says ready; a retry reads the cleaned bytes and cleans them again.
  await store.put(row.object_key, cleaned.bytes, { httpMetadata: { contentType: MEDIA_TYPES[kind] } })
  unit.add({
    sql: "UPDATE core_files SET state = 'ready', media_type = ?, byte_size = ?, sha256 = ?, width = ?, height = ?, ready_at = ? WHERE id = ? AND state = 'pending'",
    params: [MEDIA_TYPES[kind], cleaned.bytes.length, await sha256(cleaned.bytes), cleaned.width, cleaned.height, nowMs(), row.id],
  }).expect(1)
  unit.audit({ action: 'update', record: ['core.file', row.id], detail: { checked: true } })
  unit.announce('core.file.ready', { fileId: row.id, slot: row.slot }, { record: ['core.file', row.id] })
  return 'ready'
}

/**
 * Attaches a ready file to its owner, in the caller's unit. A slot that holds one file sets aside
 * the file it held, which can be restored until core.files.deleted-retention has passed. A public
 * image needs alt text first (C-23).
 */
export async function attachFile(unit: UnitView, fileId: string, target: { slot: string, ownerType: string, ownerId: string }): Promise<FileRow> {
  const row = await fileRow(fileId)
  if (!row || row.slot !== target.slot || row.owner_type !== target.ownerType || row.owner_id !== target.ownerId) {
    refuse('core.files.not-found', 'There is no such file for this place.', { status: 404 })
  }
  if (row.state === 'pending') refuse('core.files.not-ready', 'The file is still being checked. Try again in a moment.', { status: 409 })
  if (row.state !== 'ready') refuse('core.files.not-ready', 'This file was refused or removed, so it cannot be used.', { status: 409 })
  if (row.access === 'public' && row.media_type.startsWith('image/') && !row.alt_text?.trim()) {
    refuse('core.files.alt-text-required', 'A public image needs a text description before it is used.', { status: 422, fields: { altText: 'required' }, remedy: 'Describe the image for people who cannot see it.' })
  }
  const slot = await fileSlot(row.slot)
  const at = nowMs()
  if (slot && !slot.many) await setAsideOthers(unit, row, at)
  unit.add({ sql: 'UPDATE core_files SET attached_at = ? WHERE id = ? AND state = \'ready\'', params: [at, row.id] }).expect(1)
  unit.audit({ action: 'update', record: ['core.file', row.id], detail: { slot: row.slot } })
  return row
}

// Exactly the files read and announced are set aside, so two saves at once to a one-file slot cannot both land.
const SLOT_CHANGED = { code: 'core.files.slot-changed', reason: 'Someone else changed this file at the same moment, so this change was not saved.', remedy: 'Reload the page and try again.' }

async function setAsideOthers(unit: UnitView, row: FileRow, at: number) {
  const keep = await useSetting('core.files.deleted-retention') as number
  const others = await all<{ id: string }>("SELECT id FROM core_files WHERE owner_type = ? AND owner_id = ? AND slot = ? AND id != ? AND state = 'ready' AND attached_at IS NOT NULL", row.owner_type, row.owner_id, row.slot, row.id)
  for (const other of others) unit.announce('core.file.deleted', { fileId: other.id, slot: row.slot }, { record: ['core.file', other.id] })
  unit.add({
    sql: "UPDATE core_files SET state = 'deleted', deleted_at = ?, purge_after = ? WHERE owner_type = ? AND owner_id = ? AND slot = ? AND id != ? AND state = 'ready' AND attached_at IS NOT NULL",
    params: [at, at + keep * 1000, row.owner_type, row.owner_id, row.slot, row.id], // not-policy: seconds to milliseconds
  }).expect(others.length, SLOT_CHANGED)
}

/**
 * Puts a removed file back as it was, in use or waiting, while its restore period lasts (C-24), in
 * the caller's unit. Only a file that had passed its check comes back. In a slot that holds one file
 * the file it holds now is set aside in the same unit, so the owner is never without one.
 */
export async function restoreFile(unit: UnitView, fileId: string, target: { ownerType: string, ownerId: string, slots: string[] }): Promise<FileRow> {
  const row = await first<FileRow & { purge_after: number | null, ready_at: number | null }>("SELECT * FROM core_files WHERE id = ? AND state = 'deleted'", fileId)
  if (!row || row.owner_type !== target.ownerType || row.owner_id !== target.ownerId || !target.slots.includes(row.slot) || (row.attached_at === null && row.ready_at === null)) {
    refuse('core.files.not-found', 'There is no such removed file for this place.', { status: 404 })
  }
  const at = nowMs()
  if (row.purge_after !== null && row.purge_after <= at) refuse('core.files.gone', 'This file was removed too long ago to be put back.', { status: 410 })
  const slot = await fileSlot(row.slot)
  const attached = row.attached_at === null ? null : at
  if (slot && !slot.many && attached !== null) await setAsideOthers(unit, row, at)
  unit.add({ sql: "UPDATE core_files SET state = 'ready', deleted_at = NULL, purge_after = NULL, attached_at = ? WHERE id = ? AND state = 'deleted'", params: [attached, row.id] }).expect(1)
  unit.audit({ action: 'update', record: ['core.file', row.id], detail: { restored: true } })
  unit.announce('core.file.ready', { fileId: row.id, slot: row.slot }, { record: ['core.file', row.id] })
  return row
}

/** Removes a file from use. Its bytes stay until core.files.deleted-retention has passed. */
export async function detachFile(unit: UnitView, fileId: string): Promise<void> {
  const keep = await useSetting('core.files.deleted-retention') as number
  const at = nowMs()
  const row = await first<{ slot: string }>("SELECT slot FROM core_files WHERE id = ? AND state IN ('ready', 'pending')", fileId)
  unit.add({ sql: "UPDATE core_files SET state = 'deleted', deleted_at = ?, purge_after = ? WHERE id = ? AND state IN ('ready', 'pending')", params: [at, at + keep * 1000, fileId] }) // not-policy: seconds to milliseconds
  unit.audit({ action: 'delete', record: ['core.file', fileId] })
  if (row) unit.announce('core.file.deleted', { fileId, slot: row.slot }, { record: ['core.file', fileId] })
}

export interface DiscardFiles {
  ownerType: string
  /** Selects owner ids, its parameters numbered from ?1; with `except`, every owner it does not select, so it must never select NULL. */
  owners: { sql: string, params?: unknown[], except?: boolean }
  slot?: string
  id?: string
  /** Only files never attached and uploaded before this time. */
  unattachedBefore?: number
}

/** Removes a set of owners' files in one statement, with no restore period and no core.file.deleted events; the files sweep takes the bytes. */
export function discardFiles(unit: UnitView, files: DiscardFiles): UnitView {
  const params = [...files.owners.params ?? []]
  const next = (value: unknown) => `?${params.push(value)}`
  const at = next(nowMs())
  const where = [`owner_type = ${next(files.ownerType)}`, "state IN ('pending', 'ready', 'rejected')", `owner_id ${files.owners.except ? 'NOT IN' : 'IN'} (${files.owners.sql})`]
  if (files.slot) where.push(`slot = ${next(files.slot)}`)
  if (files.id) where.push(`id = ${next(files.id)}`)
  if (files.unattachedBefore !== undefined) where.push(`attached_at IS NULL AND created_at < ${next(files.unattachedBefore)}`)
  return unit.add({ sql: `UPDATE core_files SET state = 'deleted', deleted_at = ${at}, purge_after = ${at} WHERE ${where.join(' AND ')}`, params })
}

/**
 * Stores a file the server made itself, such as a data download, and attaches it to its owner in
 * the caller's unit, ready at once: it is the module's own output, so it is not checked as an
 * upload is. The slot must say `source: 'server'`. The bytes are stored and a pending row is
 * committed first, so if the caller's unit fails, the files sweep removes both after
 * core.files.upload-timeout. With `expiresAt`, the sweep removes the file once it passes.
 */
export async function storeFile(unit: UnitView, input: { slot: string, ownerType: string, ownerId: string, bytes: Uint8Array, mediaType: string, title?: string, expiresAt?: number }): Promise<string> {
  const slot = await fileSlot(input.slot)
  if (!slot || slot.source !== 'server') refuse('core.files.not-server-slot', `${input.slot} is not a slot for files the server makes.`, { status: 500 })
  if (slot.owner !== input.ownerType) refuse('core.files.not-found', 'There is no such place for a file.', { status: 500 })
  const kind = slot.accepts.find(k => MEDIA_TYPES[k] === input.mediaType)
  if (!kind) refuse('core.files.type-not-accepted', `${input.slot} does not take ${input.mediaType}.`, { status: 500 })
  if (input.bytes.length === 0) refuse('core.files.empty', 'The file is empty.', { status: 500 })
  if (input.bytes.length > await slotLimit(slot)) refuse('core.files.too-large', 'This file is larger than this place takes.', { status: 500 })

  const id = newId('fil', { random: true })
  const objectKey = `files/${crypto.randomUUID()}`
  const at = nowMs()
  await store.put(objectKey, input.bytes, { httpMetadata: { contentType: input.mediaType } })
  const pending = createUnit()
  pending.add({
    sql: "INSERT INTO core_files (id, object_key, owner_type, owner_id, slot, text_class, title, media_type, byte_size, sha256, access, state, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)",
    params: [id, objectKey, input.ownerType, input.ownerId, slot.id, slot.textClass, input.title ?? null, input.mediaType, input.bytes.length, await sha256(input.bytes), slot.access, at, input.expiresAt ?? null],
  })
  pending.audit({ action: 'create', record: ['core.file', id], detail: { slot: slot.id } })
  await pending.commit()

  const row = { id, owner_type: input.ownerType, owner_id: input.ownerId, slot: slot.id } as FileRow
  if (!slot.many) await setAsideOthers(unit, row, at)
  unit.add({ sql: "UPDATE core_files SET state = 'ready', ready_at = ?, attached_at = ? WHERE id = ? AND state = 'pending'", params: [at, at, id] }).expect(1)
  unit.audit({ action: 'update', record: ['core.file', id], detail: { attached: true } })
  unit.announce('core.file.ready', { fileId: id, slot: slot.id }, { record: ['core.file', id] })
  return id
}

/** Stores a personal upload for a module's own record, pending until core.check-file passes it. */
export async function stageUpload(unit: UnitView, input: { ownerType: string, ownerId: string, slot: string, name: string | null, bytes: Uint8Array, by: string | null }): Promise<string> {
  const id = newId('fil', { random: true })
  const objectKey = `files/${crypto.randomUUID()}`
  await store.put(objectKey, input.bytes)
  const row = [id, objectKey, input.ownerType, input.ownerId, input.slot, input.name, 'personal', input.bytes.length, await sha256(input.bytes), 'record', input.by, nowMs()]
  unit.add({
    sql: "INSERT INTO core_files (id, object_key, owner_type, owner_id, slot, original_name, text_class, media_type, byte_size, sha256, access, state, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'application/octet-stream', ?, ?, ?, 'pending', ?, ?)",
    params: row,
  })
  unit.enqueue('core.check-file', { fileId: id })
  unit.audit({ action: 'create', record: ['core.file', id], detail: { slot: input.slot } })
  return id
}

/** Whether this account may read a file with `record` access: the owning record type's module decides. */
export async function mayReadRecordFile(actor: Actor, row: { id: string, slot: string, owner_type: string, owner_id: string }): Promise<boolean> {
  const access = (await usePoint<FileAccess>('core.file-access')).find(c => c.id === row.owner_type)
  if (!access) return false
  try {
    return await access.value.canRead(actor, { type: row.owner_type, id: row.owner_id }, { id: row.id, slot: row.slot })
  }
  catch {
    return false
  }
}
