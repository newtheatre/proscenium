// Part 3's festival map: a described image in the slot `festival.map`, put to use by the director,
// shown on the festival page, its public home and its acts' panel, and taken down; an undescribed one is refused.
import { describe, expect, it } from 'vitest'
import { newId } from '#kit'
import type { Actor } from '#kit'
import { call, env, server } from '../../../../tests/integration/helpers'
import mapPut from '../../server/api/festival/festivals/[id]/map.put'
import mapDelete from '../../server/api/festival/festivals/[id]/map.delete'
import { director, req, stranger, withDays } from './stage'

const maps = server({
  'PUT /api/festival/festivals/:id/map': mapPut,
  'DELETE /api/festival/festivals/:id/map': mapDelete,
})
async function ask(actor: Actor, method: string, path: string, body?: unknown) {
  const response = await call(maps, method, path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as any }
}
async function uploaded(festivalId: string, altText: string | null): Promise<string> {
  const id = newId('fil')
  await env.DB.prepare(`INSERT INTO core_files (id, object_key, owner_type, owner_id, slot, sort, text_class, media_type, byte_size, sha256, access, state, alt_text, created_at)
    VALUES (?, ?, 'festival.festival', ?, 'festival.map', 0, 'public', 'image/png', 3, 'x', 'public', 'ready', ?, 0)`).bind(id, `files/${id}`, festivalId, altText).run()
  return id
}

describe('the festival map', () => {
  it('is put up described, shown on the festival and its home page, replaced, and taken down', async () => {
    const f = await withDays(['2027-06-18'])
    const slug = (await req(director, 'GET', `/api/festival/festivals/${f.id}`)).body.season.slug as string
    const bare = await uploaded(f.id, null)
    expect((await ask(director, 'PUT', `/api/festival/festivals/${f.id}/map`, { fileId: bare })).body.code).toBe('festival.map.undescribed')
    expect((await ask(stranger, 'PUT', `/api/festival/festivals/${f.id}/map`, { fileId: bare })).status).toBe(403)

    const first = await uploaded(f.id, 'The site, with the marquee by the north gate.')
    const put = await ask(director, 'PUT', `/api/festival/festivals/${f.id}/map`, { fileId: first })
    expect(put.status, JSON.stringify(put.body)).toBe(200)
    const view = await req(director, 'GET', `/api/festival/festivals/${f.id}`)
    expect(view.body.map).toMatchObject({ id: first, altText: 'The site, with the marquee by the north gate.' })
    await req(director, 'POST', `/api/festival/festivals/${f.id}/announce`, {})
    expect((await req(stranger, 'GET', `/api/festival/public/${slug}`)).body.map).toMatchObject({ id: first })

    const second = await uploaded(f.id, 'The site this year.')
    expect((await ask(director, 'PUT', `/api/festival/festivals/${f.id}/map`, { fileId: second })).status).toBe(200)
    expect((await req(director, 'GET', `/api/festival/festivals/${f.id}`)).body.map.id).toBe(second)

    expect((await ask(director, 'DELETE', `/api/festival/festivals/${f.id}/map`)).status).toBe(200)
    expect((await req(director, 'GET', `/api/festival/festivals/${f.id}`)).body.map).toBeNull()
  })
})
