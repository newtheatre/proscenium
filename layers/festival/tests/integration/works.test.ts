// FE-10 and FE-25: an exhibition's works made, changed, ordered, shown and withdrawn (WK-1 to WK-5),
// and the public list that shows only shown works, after the reveal, with prices and images as allowed.
import { beforeAll, describe, expect, it } from 'vitest'
import { newId, setClock } from '#kit'
import { call, env, inContext, person, rows, server } from '../../../../tests/integration/helpers'
import worksGet from '../../server/api/festival/productions/[id]/works/index.get'
import worksPost from '../../server/api/festival/productions/[id]/works/index.post'
import orderPut from '../../server/api/festival/productions/[id]/works/order.put'
import exhibitionPut from '../../server/api/festival/productions/[id]/exhibition.put'
import workPatch from '../../server/api/festival/works/[id]/index.patch'
import workDelete from '../../server/api/festival/works/[id]/index.delete'
import statePost from '../../server/api/festival/works/[id]/state.post'
import imagePut from '../../server/api/festival/works/[id]/image.put'
import publicGet from '../../server/api/festival/public/productions/[id]/works.get'
import { hasPublicWorks } from '../../server/works'
import { production, season } from './stage'

const app = server({
  'GET /api/festival/productions/:id/works': worksGet,
  'POST /api/festival/productions/:id/works': worksPost,
  'PUT /api/festival/productions/:id/works/order': orderPut,
  'PUT /api/festival/productions/:id/exhibition': exhibitionPut,
  'PATCH /api/festival/works/:id': workPatch,
  'DELETE /api/festival/works/:id': workDelete,
  'POST /api/festival/works/:id/state': statePost,
  'PUT /api/festival/works/:id/image': imagePut,
  'GET /api/festival/public/productions/:id/works': publicGet,
})
const curator = person(['festival.work.manage'])
const stranger = person([])
const NOON = Date.UTC(2031, 5, 4, 12)

async function req<T = any>(actor: ReturnType<typeof person> | null, method: string, path: string, body?: unknown): Promise<{ status: number, body: T }> {
  const response = await call(app, method, path, { actor: actor ?? undefined, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}

const fields = (f: Record<string, unknown> = {}) => ({ title: 'Untitled', artistName: 'A. Painter', medium: null, dimensions: null, year: null, description: null, location: null, sale: 'not-for-sale', price: null, imageShown: false, imageCredit: null, ...f })

async function exhibition() {
  const s = await season({ startsOn: '2031-06-01', endsOn: '2031-06-10' })
  return (await production(s.id, { title: 'Works show' })).id
}

async function add(productionId: string, f: Record<string, unknown> = {}): Promise<string> {
  const res = await req(curator, 'POST', `/api/festival/productions/${productionId}/works`, fields(f))
  expect(res.status, JSON.stringify(res.body)).toBe(200)
  return res.body.workId
}

async function image(workId: string, altText: string | null): Promise<string> {
  const id = newId('fil')
  await env.DB.prepare(`INSERT INTO core_files (id, object_key, owner_type, owner_id, slot, sort, text_class, media_type, byte_size, sha256, access, state, alt_text, attached_at, created_at)
    VALUES (?, ?, 'festival.work', ?, 'festival.work-image', 0, 'public', 'image/png', 3, 'x', 'public', 'ready', ?, ?, 0)`).bind(id, `files/${id}`, workId, altText, altText ? 1 : null).run()
  return id
}

beforeAll(() => {
  setClock(NOON)
})

describe('an exhibition\'s works (FE-10)', () => {
  it('adds works as drafts in order, making the exhibition with the first, and refuses anyone without the ability', async () => {
    const p = await exhibition()
    const first = await add(p, { title: 'Harbour' })
    const second = await add(p, { title: 'Field', location: 'Room 1' })
    const view = await req(curator, 'GET', `/api/festival/productions/${p}/works`)
    expect(view.body.exhibition).toMatchObject({ showPrices: true, enquiries: 'none', orderBy: 'manual', worksFrom: null })
    expect(view.body.works.map((w: { id: string, state: string }) => [w.id, w.state])).toEqual([[first, 'draft'], [second, 'draft']])
    expect((await req(stranger, 'POST', `/api/festival/productions/${p}/works`, fields())).status).toBe(403)
    expect((await rows('SELECT action FROM core_audit WHERE record_id = ?', first)).map(r => r.action)).toEqual(['create'])
  })

  it('wk-2: a work for sale needs a price to be shown, and a shown one cannot lose it', async () => {
    const p = await exhibition()
    const w = await add(p, { sale: 'for-sale' })
    const refused = await req(curator, 'POST', `/api/festival/works/${w}/state`, { to: 'shown' })
    expect(refused.status).toBe(422)
    expect(refused.body.code).toBe('festival.work.price-needed')
    expect((await req(curator, 'PATCH', `/api/festival/works/${w}`, { price: 25000 })).status).toBe(200)
    expect((await req(curator, 'POST', `/api/festival/works/${w}/state`, { to: 'shown' })).status).toBe(200)
    expect((await req(curator, 'PATCH', `/api/festival/works/${w}`, { price: null })).body.code).toBe('festival.work.price-needed')
  })

  it('wk-3 to wk-5: shown works are withdrawn and shown again, never back to draft, and only drafts are deleted', async () => {
    const p = await exhibition()
    const w = await add(p)
    expect((await req(curator, 'POST', `/api/festival/works/${w}/state`, { to: 'shown' })).status).toBe(200)
    expect((await req(curator, 'DELETE', `/api/festival/works/${w}`)).body.code).toBe('festival.work.not-draft')
    expect((await req(curator, 'POST', `/api/festival/works/${w}/state`, { to: 'draft' })).body.code).toBe('festival.work.move')
    expect((await req(curator, 'POST', `/api/festival/works/${w}/state`, { to: 'withdrawn' })).status).toBe(200)
    expect((await req(curator, 'POST', `/api/festival/works/${w}/state`, { to: 'shown' })).status).toBe(200)
    const draft = await add(p)
    expect((await req(curator, 'DELETE', `/api/festival/works/${draft}`)).status).toBe(200)
    expect(await rows('SELECT id FROM festival_works WHERE id = ?', draft)).toEqual([])
  })

  it('orders works by hand, or by artist or title as the exhibition chooses', async () => {
    const p = await exhibition()
    const a = await add(p, { title: 'Bay', artistName: 'Zed' })
    const b = await add(p, { title: 'Cove', artistName: 'Amy' })
    const c = await add(p, { title: 'Arch', artistName: 'Max' })
    expect((await req(curator, 'PUT', `/api/festival/productions/${p}/works/order`, { ids: [c, a, b] })).status).toBe(200)
    const ids = async () => (await req(curator, 'GET', `/api/festival/productions/${p}/works`)).body.works.map((w: { id: string }) => w.id)
    expect(await ids()).toEqual([c, a, b])
    const settings = { worksFrom: null, showPrices: true, enquiries: 'none', enquiriesEmail: null, orderBy: 'artist' }
    expect((await req(curator, 'PUT', `/api/festival/productions/${p}/exhibition`, settings)).status).toBe(200)
    expect(await ids()).toEqual([b, c, a])
    await req(curator, 'PUT', `/api/festival/productions/${p}/exhibition`, { ...settings, orderBy: 'title' })
    expect(await ids()).toEqual([c, a, b])
    expect((await req(curator, 'PUT', `/api/festival/productions/${p}/exhibition`, { ...settings, enquiries: 'email' })).body.code).toBe('festival.exhibition.email-needed')
  })

  it('refuses an image nobody has described', async () => {
    const p = await exhibition()
    const w = await add(p)
    const file = await image(w, null)
    await rows('UPDATE core_files SET attached_at = NULL WHERE id = ?', file)
    expect((await req(curator, 'PUT', `/api/festival/works/${w}/image`, { fileId: file })).body.code).toBe('festival.work.image-undescribed')
  })
})

describe('the public works (P6, WK-6, WK-7)', () => {
  it('shows only shown works of a published production, after the reveal, with an image only when the artist agreed', async () => {
    const p = await exhibition()
    const shown = await add(p, { title: 'Shown', imageShown: true, imageCredit: 'J. Lens' })
    const hidden = await add(p, { title: 'Private image' })
    await add(p, { title: 'Still a draft' })
    for (const w of [shown, hidden]) await req(curator, 'POST', `/api/festival/works/${w}/state`, { to: 'shown' })
    await image(shown, 'A harbour at dusk')
    await image(hidden, 'A field')
    const res = await req(null, 'GET', `/api/festival/public/productions/${p}/works`)
    expect(res.status).toBe(200)
    expect(res.body.works.map((w: { title: string }) => w.title)).toEqual(['Shown', 'Private image'])
    expect(res.body.works[0].image).toMatchObject({ altText: 'A harbour at dusk', credit: 'J. Lens' })
    expect(res.body.works[1].image).toBeNull()
    await req(curator, 'PUT', `/api/festival/productions/${p}/exhibition`, { worksFrom: NOON + 60_000, showPrices: true, enquiries: 'none', enquiriesEmail: null, orderBy: 'manual' })
    expect((await req(null, 'GET', `/api/festival/public/productions/${p}/works`)).body.works).toEqual([])
    expect(await inContext(() => hasPublicWorks(p))).toBe(false)
    await rows('UPDATE core_productions SET state = \'draft\' WHERE id = ?', p)
    await req(curator, 'PUT', `/api/festival/productions/${p}/exhibition`, { worksFrom: null, showPrices: true, enquiries: 'none', enquiriesEmail: null, orderBy: 'manual' })
    expect((await req(null, 'GET', `/api/festival/public/productions/${p}/works`)).body.works).toEqual([])
  })

  it('wk-7: prices only when the exhibition shows them, none once sold, and the enquiries address only by email', async () => {
    const p = await exhibition()
    const forSale = await add(p, { title: 'For sale', sale: 'for-sale', price: 12000 })
    const sold = await add(p, { title: 'Sold', sale: 'for-sale', price: 9000 })
    for (const w of [forSale, sold]) await req(curator, 'POST', `/api/festival/works/${w}/state`, { to: 'shown' })
    await req(curator, 'PATCH', `/api/festival/works/${sold}`, { sale: 'sold' })
    const settings = { worksFrom: null, showPrices: true, enquiries: 'email', enquiriesEmail: 'gallery@example.org', orderBy: 'manual' }
    await req(curator, 'PUT', `/api/festival/productions/${p}/exhibition`, settings)
    let res = await req(null, 'GET', `/api/festival/public/productions/${p}/works`)
    expect(res.body.enquiriesEmail).toBe('gallery@example.org')
    expect(res.body.works.map((w: { sale: string, price: number | null }) => [w.sale, w.price])).toEqual([['for-sale', 12000], ['sold', null]])
    await req(curator, 'PUT', `/api/festival/productions/${p}/exhibition`, { ...settings, showPrices: false, enquiries: 'none', enquiriesEmail: null })
    res = await req(null, 'GET', `/api/festival/public/productions/${p}/works`)
    expect(res.body.enquiriesEmail).toBeNull()
    expect(res.body.works.map((w: { price: number | null }) => w.price)).toEqual([null, null])
  })
})
