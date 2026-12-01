// An item's photos and manuals or receipts (INV-10; part 2): core files in two slots, checked by core
// before they are served; at most eight photos and five documents (part 5, the slots' limits).
import { all, nowMs, refuse, useSetting, type Actor, type UnitView } from '#kit'
import { fileUrl, stageUpload } from '#modules/core'
import { ITEM_FILE_SLOTS, ITEM_PHOTO_LIMIT, type ItemFile, type ItemFileKind, type ItemFiles } from '../shared/item-files'

const OWNER = 'inventory.item'
const MEGABYTE = 1024 * 1024 // not-policy: unit of size
const MOST: Record<ItemFileKind, number> = { photo: ITEM_PHOTO_LIMIT, document: 5 } // not-policy: the slots' limits in part 5
const LIMIT = { photo: 'core.files.image-limit', document: 'core.files.document-limit' } as const

async function filesIn(itemId: string, kind: ItemFileKind): Promise<ItemFile[]> {
  const rows = await all<Omit<ItemFile, 'url'>>(`SELECT id, original_name AS name, state, media_type AS mediaType FROM core_files
    WHERE owner_type = ? AND owner_id = ? AND slot = ? AND state IN ('pending', 'ready', 'rejected') ORDER BY created_at, id`, OWNER, itemId, ITEM_FILE_SLOTS[kind])
  return rows.map(r => ({ ...r, url: fileUrl(r.id) }))
}

export async function itemFiles(itemId: string): Promise<ItemFiles> {
  const [photos, documents] = await Promise.all([filesIn(itemId, 'photo'), filesIn(itemId, 'document')])
  return { photos, documents }
}

export async function itemFileLimit(kind: ItemFileKind): Promise<number> {
  return (await useSetting(LIMIT[kind]) as number) * MEGABYTE
}

/** Stores a photo or document on the item, pending until core has checked it. */
export async function uploadItemFile(unit: UnitView, actor: Actor, itemId: string, input: { kind: ItemFileKind, name: string, bytes: Uint8Array }): Promise<{ id: string, state: 'pending' }> {
  if (input.bytes.length === 0) refuse('core.files.empty', 'The file is empty.', { status: 422, fields: { file: 'empty' } })
  if (input.bytes.length > await itemFileLimit(input.kind)) refuse('core.files.too-large', 'This file is larger than this place takes.', { status: 413, fields: { file: 'too-large' } })
  const held = (await filesIn(itemId, input.kind)).filter(f => f.state !== 'rejected').length
  if (held >= MOST[input.kind]) {
    refuse('inventory.item.files-full', `An item holds at most ${MOST[input.kind]} ${input.kind === 'photo' ? 'photos' : 'documents'}.`, { status: 422, fields: { file: 'inventory.item.files-full' }, remedy: 'Remove one it no longer needs.' })
  }
  const id = await stageUpload(unit, { ownerType: OWNER, ownerId: itemId, slot: ITEM_FILE_SLOTS[input.kind], name: input.name, bytes: input.bytes, by: actor.accountId ?? null })
  unit.audit({ action: 'update', record: [OWNER, itemId], detail: { fileAdded: id } })
  return { id, state: 'pending' }
}

export async function removeItemFile(unit: UnitView, itemId: string, fileId: string): Promise<void> {
  const { photos, documents } = await itemFiles(itemId)
  if (![...photos, ...documents].some(f => f.id === fileId)) refuse('core.not-found', 'There is no such file on this item.', { status: 404 })
  const at = nowMs()
  unit.add({
    sql: "UPDATE core_files SET state = 'deleted', deleted_at = ?1, purge_after = ?1 WHERE id = ?2 AND owner_type = ?3 AND owner_id = ?4 AND state IN ('pending', 'ready', 'rejected')", // not-policy: numbered parameters
    params: [at, fileId, OWNER, itemId],
  }).expect(1, { code: 'inventory.item.changed', reason: 'This item changed while you were looking at it.' })
  unit.audit({ action: 'update', record: [OWNER, itemId], detail: { fileRemoved: fileId } })
}
