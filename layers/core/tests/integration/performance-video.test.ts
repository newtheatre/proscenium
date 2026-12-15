// C-64: a performance's video is refused unless it parses to a switched-on host and has a kind (VL1);
// a livestream shows from doors to the end and a recording from the end (VL2); a host switched off
// keeps the address and shows only the watch link.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import createVenue from '../../server/api/core/venues/index.post'
import videoPut from '../../server/api/core/performances/[id]/video.put'
import { createPerformance, createProduction, schedulePerformances } from '../../server/services'
import { publicProduction, type PublicProduction } from '../../server/programme/public'
import { changeSetting, createUnit, type UnitView } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { call, env, inContext, person, rows, server } from '../../../../tests/integration/helpers'

const admin = person(['core.venue.manage', 'core.performance.schedule', 'core.programme.configure'])
const handle = server({ 'POST /api/core/venues': createVenue, 'PUT /api/core/performances/:id/video': videoPut })
const req = async (path: string, body: object, actor = admin) => {
  const r = await call(handle, path.startsWith('/api/core/venues') ? 'POST' : 'PUT', path, { actor, body })
  return { status: r.status, body: await r.json() as any }
}
const inUnit = <T>(fn: (unit: UnitView) => Promise<T>) => inContext(async () => {
  const unit = createUnit()
  const out = await fn(unit)
  await unit.commit()
  return out
}, admin)
const at = (iso: string) => Date.parse(iso)
const START = at('2031-10-01T18:00:00Z')
const END = at('2031-10-01T20:00:00Z')
const DOORS = at('2031-10-01T17:30:00Z')
const YOUTUBE = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'

let n = 0
async function show(): Promise<{ id: string, slug: string }> {
  resetRateLimits()
  const v = await req('/api/core/venues', { name: `Screen ${++n}` })
  const productionId = await inUnit(unit => createProduction(unit, { title: `Streamed ${n}`, kind: 'event' }))
  const id = await inUnit(unit => createPerformance(unit, { productionId, spaceId: v.body.spaceId, startsAt: START, endsAt: END, doorsAt: DOORS }))
  await inUnit(unit => schedulePerformances(unit, [id]))
  await rows('UPDATE core_productions SET state = \'published\', published_at = 1, summary = \'s\' WHERE id = ?', productionId)
  const [{ slug }] = await rows<{ slug: string }>('SELECT slug FROM core_productions WHERE id = ?', productionId) as [{ slug: string }]
  return { id, slug }
}
const videoAt = async (slug: string, now: number) => (await inContext(async () => await publicProduction(slug, { now }) as PublicProduction)).performances[0]!.video
const hosts = (value: string[]) => inUnit(unit => changeSetting(unit, 'core.video.player-hosts', value, { reason: 'test', confirm: true }))

beforeAll(async () => {
  resetRateLimits()
  await inUnit(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { confirm: true }))
})
afterAll(async () => {
  await env.DB.prepare("DELETE FROM core_settings WHERE key = 'core.locale.time-zone'").run()
})

describe('a performance\'s video (C-64)', () => {
  it('needs a kind and an address on a switched-on host (VL1)', async () => {
    const s = await show()
    const put = (body: object, actor = admin) => req(`/api/core/performances/${s.id}/video`, body, actor)
    expect((await put({ videoUrl: YOUTUBE, videoKind: null })).body.code).toBe('core.performance.video-kind')
    expect((await put({ videoUrl: 'https://www.youtube.com.example/watch?v=dQw4w9WgXcQ', videoKind: 'live' })).body.code).toBe('core.performance.video-host')
    expect((await put({ videoUrl: 'https://iframe.videodelivery.net/5d5bc37ffcf54c9b82e996823bffbb81', videoKind: 'live' })).body.code).toBe('core.performance.video-host')
    expect((await put({ videoUrl: 'http://youtu.be/dQw4w9WgXcQ', videoKind: 'live' })).status).toBe(422)
    expect((await put({ videoUrl: YOUTUBE, videoKind: 'live' }, person(['core.production.view']))).status).toBe(403)
    expect((await put({ videoUrl: YOUTUBE, videoKind: 'live' })).status).toBe(200)
    expect(await rows('SELECT video_url, video_kind FROM core_performances WHERE id = ?', s.id)).toEqual([{ video_url: YOUTUBE, video_kind: 'live' }])
    expect((await put({ videoUrl: null, videoKind: null })).status).toBe(200)
    expect(await rows('SELECT video_url, video_kind FROM core_performances WHERE id = ?', s.id)).toEqual([{ video_url: null, video_kind: null }])
  })

  it('shows a livestream from doors to the end, and a recording from the end (VL2)', async () => {
    const s = await show()
    await req(`/api/core/performances/${s.id}/video`, { videoUrl: YOUTUBE, videoKind: 'live' })
    expect(await videoAt(s.slug, DOORS - 1)).toBeNull()
    expect(await videoAt(s.slug, DOORS)).toEqual({ kind: 'live', host: 'youtube', videoId: 'dQw4w9WgXcQ', watchUrl: YOUTUBE, playable: true, origin: 'https://www.youtube-nocookie.com' })
    expect(await videoAt(s.slug, END)).toBeNull()
    await req(`/api/core/performances/${s.id}/video`, { videoUrl: 'https://vimeo.com/76979871', videoKind: 'recording' })
    expect(await videoAt(s.slug, END - 1)).toBeNull()
    expect(await videoAt(s.slug, END)).toMatchObject({ kind: 'recording', host: 'vimeo', videoId: '76979871', playable: true })
  })

  it('keeps the address of a host switched off and shows only the watch link', async () => {
    const s = await show()
    await req(`/api/core/performances/${s.id}/video`, { videoUrl: YOUTUBE, videoKind: 'recording' })
    await hosts(['vimeo'])
    try {
      expect(await videoAt(s.slug, END)).toMatchObject({ host: 'youtube', watchUrl: YOUTUBE, playable: false })
    }
    finally {
      await hosts(['youtube', 'vimeo'])
    }
  })
})
