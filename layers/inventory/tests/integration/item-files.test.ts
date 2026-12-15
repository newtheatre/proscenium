// An item's photos and documents (INV-10; part 2, inventory_items): uploaded by whoever may change
// the item, at most eight photos and five documents, listed on the item page, and removed again.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { newId, setClock, type Actor } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { deliver, env, inContext, person, rows, server } from '../../../../tests/integration/helpers'
import access from '../../server/contributions/core.file-access/item'
import readItem from '../../server/api/inventory/items/[id]/index.get'
import addFile from '../../server/api/inventory/items/[id]/files/index.post'
import removeFile from '../../server/api/inventory/items/[id]/files/[fileId].delete'
import { item, ready, shelf, type Shelf } from './stage'

const app = server({
  'GET /api/inventory/items/:id': readItem,
  'POST /api/inventory/items/:id/files': addFile,
  'DELETE /api/inventory/items/:id/files/:fileId': removeFile,
})
const on = (ability: string, s: Shelf) => ({ ability, via: 'role', record: { type: 'inventory.department', id: s.departmentId } })
const scoped = (s: Shelf, abilities: string[]) => person([], { grants: abilities.map(a => on(a, s)) } as never)

async function send(method: string, path: string, actor: Actor, body?: Uint8Array | object) {
  const headers: Record<string, string> = { 'host': 'test', 'x-test-actor': JSON.stringify(actor), 'idempotency-key': newId('req') }
  const binary = body instanceof Uint8Array
  if (body !== undefined) headers['content-type'] = binary ? 'application/octet-stream' : 'application/json'
  const response = await app(new Request(`http://test${path}`, { method, headers, body: binary ? body as BodyInit : body === undefined ? undefined : JSON.stringify(body) }))
  return { status: response.status, body: await response.json() as any }
}
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]
const ascii = (s: string) => [...s].map(c => c.charCodeAt(0))
function png() {
  const chunk = (type: string, data: number[]) => [...u32(data.length), ...ascii(type), ...data, 0, 0, 0, 0]
  return new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, ...chunk('IHDR', [...u32(400), ...u32(600), 8, 6, 0, 0, 0]), ...chunk('IDAT', [1, 2, 3]), ...chunk('IEND', [])])
}
const PDF = new TextEncoder().encode('%PDF-1.7\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF')
const add = (itemId: string, kind: 'photo' | 'document', name: string, actor: Actor, bytes: Uint8Array) =>
  send('POST', `/api/inventory/items/${itemId}/files?kind=${kind}&name=${name}`, actor, bytes)
async function filed(itemId: string, slot: string, count: number) {
  for (let i = 0; i < count; i++) {
    await rows('INSERT INTO core_files (id, object_key, owner_type, owner_id, slot, text_class, media_type, byte_size, sha256, access, state, created_at) VALUES (?, ?, \'inventory.item\', ?, ?, \'personal\', \'image/png\', 1, \'x\', \'record\', \'ready\', ?)',
      newId('fil'), `files/${newId('obj')}`, itemId, slot, Date.now())
  }
}

beforeAll(ready)
afterEach(async () => {
  resetRateLimits()
  await env.DB.batch([env.DB.prepare('DELETE FROM core_files'), env.DB.prepare('DELETE FROM core_jobs')])
})
afterAll(() => setClock(undefined))

describe('an item\'s photos and documents (INV-10)', () => {
  it('takes a photo and a document from whoever may change the item, checks them, and lists them on the item', async () => {
    const s = await shelf()
    const itemId = await item(s)
    const lead = scoped(s, ['inventory.item.edit'])
    const viewer = scoped(s, ['inventory.item.view'])
    expect((await add(itemId, 'photo', 'front.png', viewer, png())).status).toBe(403)
    const photo = await add(itemId, 'photo', 'front.png', lead, png())
    expect(photo.status, JSON.stringify(photo.body)).toBe(200)
    expect(photo.body.state).toBe('pending')
    const manual = await add(itemId, 'document', 'manual.pdf', lead, PDF)
    expect(manual.status, JSON.stringify(manual.body)).toBe(200)
    expect((await add(itemId, 'drawing' as never, 'plan.pdf', lead, PDF)).status).toBe(422)
    await deliver()

    const page = await send('GET', `/api/inventory/items/${itemId}`, viewer)
    expect(page.body.files).toEqual({
      photos: [{ id: photo.body.id, name: 'front.png', state: 'ready', mediaType: 'image/png', url: `/files/${photo.body.id}` }],
      documents: [{ id: manual.body.id, name: 'manual.pdf', state: 'ready', mediaType: 'application/pdf', url: `/files/${manual.body.id}` }],
    })
    expect(await rows('SELECT 1 FROM core_audit WHERE record_type = \'inventory.item\' AND record_id = ? AND detail LIKE \'%fileAdded%\'', itemId)).toHaveLength(2)
  })

  it('holds at most eight photos and five documents', async () => {
    const s = await shelf()
    const itemId = await item(s)
    const lead = scoped(s, ['inventory.item.edit'])
    await filed(itemId, 'inventory.item-photo', 8)
    await filed(itemId, 'inventory.item-document', 5)
    const photo = await add(itemId, 'photo', 'ninth.png', lead, png())
    expect(photo.status).toBe(422)
    expect(photo.body.data?.code ?? photo.body.code).toBe('inventory.item.files-full')
    expect((await add(itemId, 'document', 'sixth.pdf', lead, PDF)).status).toBe(422)
  })

  it('removes a file, for whoever may change the item only', async () => {
    const s = await shelf()
    const itemId = await item(s)
    const lead = scoped(s, ['inventory.item.edit'])
    const viewer = scoped(s, ['inventory.item.view'])
    const id = (await add(itemId, 'photo', 'front.png', lead, png())).body.id as string
    expect((await send('DELETE', `/api/inventory/items/${itemId}/files/${id}`, viewer, {})).status).toBe(403)
    expect((await send('DELETE', `/api/inventory/items/${itemId}/files/fil_missing`, lead, {})).status).toBe(404)
    expect((await send('DELETE', `/api/inventory/items/${itemId}/files/${id}`, lead, {})).status).toBe(200)
    expect((await send('GET', `/api/inventory/items/${itemId}`, lead)).body.files.photos).toEqual([])
    // Removed with no restore period, so the next files sweep takes the bytes.
    const [gone] = await rows<{ state: string, deleted_at: number, purge_after: number }>('SELECT state, deleted_at, purge_after FROM core_files WHERE id = ?', id)
    expect(gone).toMatchObject({ state: 'deleted', purge_after: gone!.deleted_at })
    expect((await send('DELETE', `/api/inventory/items/${itemId}/files/${id}`, lead, {})).status).toBe(404)
  })

  it('lets whoever sees the department read both, and a borrower see the photos of lendable kit only', async () => {
    const s = await shelf()
    const itemId = await item(s)
    const record = { type: 'inventory.item', id: itemId }
    const photo = { id: 'fil_p', slot: 'inventory.item-photo' }
    const document = { id: 'fil_d', slot: 'inventory.item-document' }
    const viewer = scoped(s, ['inventory.item.view'])
    const borrower = person(['inventory.catalogue.browse'])
    const stranger = person([])
    expect(await inContext(() => access.canRead(viewer, record, document))).toBe(true)
    expect(await inContext(() => access.canRead(borrower, record, photo))).toBe(true)
    expect(await inContext(() => access.canRead(borrower, record, document))).toBe(false)
    expect(await inContext(() => access.canRead(stranger, record, photo))).toBe(false)
    await rows('UPDATE inventory_items SET lendable = 0 WHERE id = ?', itemId)
    expect(await inContext(() => access.canRead(borrower, record, photo))).toBe(false)
  })
})
