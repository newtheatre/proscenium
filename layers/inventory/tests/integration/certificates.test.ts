// Inspection certificates (INV-33, N5, S7): a result's certificate goes into its own slot, uploaded
// by whoever may record inspections in the item's department, shown with the result, and read only
// by people who see that department.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { newId, setClock, type Actor } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import upload from '../../../core/server/api/core/files/index.post'
import serveFile from '../../../core/server/routes/files/[id].get'
import { deliver, env, person, rows, sent, server } from '../../../../tests/integration/helpers'
import recordRoute from '../../server/api/inventory/items/[id]/inspections.post'
import readItem from '../../server/api/inventory/items/[id]/index.get'
import { item, ready, shelf, type Shelf } from './stage'

const app = server({
  'POST /api/core/files': upload,
  'GET /files/:id': serveFile,
  'POST /api/inventory/items/:id/inspections': recordRoute,
  'GET /api/inventory/items/:id': readItem,
})
const TODAY = '2026-11-24'
const SLOT = 'inventory.inspection-certificate'

const on = (ability: string, s: Shelf) => ({ ability, via: 'role', record: { type: 'inventory.department', id: s.departmentId } })
const scoped = (s: Shelf, abilities: string[]) => person([], { grants: abilities.map(a => on(a, s)) } as never)

function send(method: string, path: string, actor: Actor, body?: Uint8Array | object) {
  const headers: Record<string, string> = { 'host': 'test', 'x-test-actor': JSON.stringify(actor), 'idempotency-key': newId('req') }
  let payload: BodyInit | undefined
  if (body instanceof Uint8Array) {
    headers['content-type'] = 'application/octet-stream'
    payload = body as BodyInit
  }
  else if (body !== undefined) {
    headers['content-type'] = 'application/json'
    payload = JSON.stringify(body)
  }
  return app(new Request(`http://test${path}`, { method, headers, body: payload }))
}
async function json(r: Promise<Response>) {
  const response = await r
  return { status: response.status, body: await response.json() as any }
}

const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]
const ascii = (s: string) => [...s].map(c => c.charCodeAt(0))
function png() {
  const chunk = (type: string, data: number[]) => [...u32(data.length), ...ascii(type), ...data, 0, 0, 0, 0]
  return new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, ...chunk('IHDR', [...u32(400), ...u32(600), 8, 6, 0, 0, 0]), ...chunk('IDAT', [1, 2, 3]), ...chunk('IEND', [])])
}

/** An item with a kind due on it and one passing result, recorded by someone in its department. */
async function inspected() {
  const s = await shelf()
  const kindId = newId('kik')
  await rows('INSERT INTO inventory_inspection_kinds (id, name, interval_days, inspector_requirements, contractor_allowed, certificate, created_at, updated_at) VALUES (?, ?, 365, \'[]\', 1, \'required\', ?, ?)', kindId, `Lifting ${kindId.slice(-6)}`, Date.now(), Date.now())
  await rows('INSERT INTO inventory_category_inspections (category_id, kind_id) VALUES (?, ?)', s.categoryId, kindId)
  const itemId = await item(s)
  await rows('INSERT INTO inventory_inspection_dues (item_id, kind_id, source, next_due_on) VALUES (?, ?, \'category\', ?)', itemId, kindId, TODAY)
  const recorder = scoped(s, ['inventory.inspection.record', 'inventory.item.view'])
  const result = await json(send('POST', `/api/inventory/items/${itemId}/inspections`, recorder, { kindId, doneOn: TODAY, result: 'pass', contractor: 'Hoist Safe Ltd' }))
  expect(result.status, JSON.stringify(result.body)).toBe(200)
  return { s, itemId, inspectionId: result.body.inspectionId as string, recorder }
}
const attach = (inspectionId: string, actor: Actor) => json(send('POST', `/api/core/files?slot=${SLOT}&owner=${inspectionId}&name=certificate.png`, actor, png()))

beforeAll(ready)
afterEach(async () => {
  sent.length = 0
  resetRateLimits()
  await env.DB.batch([env.DB.prepare('DELETE FROM core_files'), env.DB.prepare('DELETE FROM core_jobs')])
})
afterAll(() => setClock(undefined))

describe('an inspection\'s certificate (INV-33, N5)', () => {
  it('is uploaded by a recorder in the item\'s department and shown with the result', async () => {
    const { itemId, inspectionId, recorder } = await inspected()
    const uploaded = await attach(inspectionId, recorder)
    expect(uploaded.status, JSON.stringify(uploaded.body)).toBe(200)
    await deliver()
    const page = await json(send('GET', `/api/inventory/items/${itemId}`, recorder))
    const row = page.body.inspections.find((r: { id: string }) => r.id === inspectionId)
    expect(row.certificate).toEqual({ url: `/files/${uploaded.body.id}`, name: 'certificate.png' })
  })

  it('is refused to someone who may not record inspections there', async () => {
    const { s, inspectionId } = await inspected()
    expect((await attach(inspectionId, scoped(s, ['inventory.item.view']))).status).toBe(403)
    expect((await attach(inspectionId, scoped(await shelf(), ['inventory.inspection.record']))).status).toBe(403)
  })

  it('is read by people who see the item\'s department, and by nobody else', async () => {
    const { s, inspectionId, recorder } = await inspected()
    const { body } = await attach(inspectionId, recorder)
    await deliver()
    expect((await send('GET', `/files/${body.id}`, scoped(s, ['inventory.item.view']))).status).toBe(200)
    expect((await send('GET', `/files/${body.id}`, scoped(await shelf(), ['inventory.item.view']))).status).toBe(404)
  })
})
