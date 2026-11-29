// C-64: a performance's livestream or recording. The address is checked against the switched-on
// hosts (VL1), shown only in its window except to staff (VL2), and the page lists frames only for them (VL5).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createApp, createRouter, defineEventHandler, toWebHandler } from 'h3'
import createProduction from '../../../core/server/api/core/productions/index.post'
import patchProduction from '../../../core/server/api/core/productions/[id]/index.patch'
import publishProduction from '../../../core/server/api/core/productions/[id]/publish.post'
import addPerformance from '../../../core/server/api/core/productions/[id]/performances/index.post'
import patchPerformance from '../../../core/server/api/core/performances/[id]/index.patch'
import schedule from '../../../core/server/api/core/performances/[id]/schedule.post'
import cancelPerformance from '../../../core/server/api/core/performances/[id]/cancel.post'
import createVenue from '../../../core/server/api/core/venues/index.post'
import readProduction from '../../server/api/public-site/productions/[slug].get'
import frames from '../../server/middleware/20.video-frames'
import { changeSetting, createUnit } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { call, env, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'

const handle = server({
  'POST /api/core/productions': createProduction,
  'PATCH /api/core/productions/:id': patchProduction,
  'POST /api/core/productions/:id/publish': publishProduction,
  'POST /api/core/productions/:id/performances': addPerformance,
  'PATCH /api/core/performances/:id': patchPerformance,
  'POST /api/core/performances/:id/schedule': schedule,
  'POST /api/core/performances/:id/cancel': cancelPerformance,
  'POST /api/core/venues': createVenue,
  'GET /api/public-site/productions/:slug': readProduction,
})
const admin = person(['core.production.create', 'core.production.edit', 'core.production.publish', 'core.performance.schedule', 'core.performance.cancel', 'core.venue.manage', 'core.production.view'])

const page = createApp({ onRequest(event) { event.context.cloudflare = { env } } })
page.use(frames)
page.use(createRouter().use('/**', defineEventHandler(() => 'the page')))
const pages = toWebHandler(page)
const visitPage = (path: string) => pages(new Request(`http://test${path}`, { headers: { host: 'test', accept: 'text/html' } }))

async function req<T = any>(method: string, path: string, body?: object, actor: ReturnType<typeof person> | undefined = admin): Promise<{ status: number, body: T }> {
  const r = await call(handle, method, path, { actor, body })
  return { status: r.status, body: await r.json() as T }
}
const term = async (vocabulary: string, slug: string) =>
  (await rows<{ id: string }>('SELECT id FROM core_terms WHERE vocabulary_key = ? AND slug = ?', vocabulary, slug))[0]!.id
const setting = (key: string, value: unknown) => inContext(async () => {
  const unit = createUnit()
  await changeSetting(unit, key as never, value, { confirm: true })
  await unit.commit()
})

const YOUTUBE = 'https://youtu.be/dQw4w9WgXcQ'
const VIMEO = 'https://vimeo.com/76979871'
const STREAM = 'https://customer-abc123.cloudflarestream.com/0123456789abcdef0123456789abcdef/watch'
const HOUR = 3_600_000
let n = 0
let venue: { venueId: string, spaceId: string }

async function show(): Promise<{ id: string, slug: string, performanceId: string }> {
  const { body } = await req('POST', '/api/core/productions', { title: `Streamed show ${++n}`, kind: 'own' })
  await req('PATCH', `/api/core/productions/${body.id}`, {
    summary: 'A play.', categoryTermId: await term('core.production-category', 'play'), effectsConfirmedNone: true, advisoriesConfirmedNone: true, externalBookingUrl: 'https://tickets.example/book',
  })
  expect((await req('POST', `/api/core/productions/${body.id}/publish`, {})).status).toBe(200)
  const added = await req('POST', `/api/core/productions/${body.id}/performances`, { venueId: venue.venueId, spaceId: venue.spaceId, startsAt: Date.parse(`2031-03-${String(n).padStart(2, '0')}T19:30:00Z`) })
  expect(added.status, JSON.stringify(added.body)).toBe(200)
  expect((await req('POST', `/api/core/performances/${added.body.id}/schedule`, {})).status).toBe(200)
  const slug = (await rows<{ slug: string }>('SELECT slug FROM core_productions WHERE id = ?', body.id))[0]!.slug
  return { id: body.id, slug, performanceId: added.body.id }
}
// Puts the performance's doors, start and end around now, as the evening would.
const placeAround = (id: string, doorsAgo: number, endsIn: number) => env.DB.prepare('UPDATE core_performances SET doors_at = ?, starts_at = ?, ends_at = ? WHERE id = ?')
  .bind(Date.now() - doorsAgo, Date.now() - doorsAgo + HOUR / 2, Date.now() + endsIn, id).run()
const visitor = person([])
const videoOf = async (slug: string, actor = visitor) => (await req('GET', `/api/public-site/productions/${slug}`, undefined, actor)).body.performances[0].video

beforeEach(async () => {
  resetRateLimits()
  await setModule('public-site', true)
  await setting('core.locale.time-zone', 'Europe/London')
  if (!venue) venue = (await req('POST', '/api/core/venues', { name: 'The Streaming House' })).body
})
afterEach(async () => {
  await env.DB.prepare("DELETE FROM core_settings WHERE key IN ('core.video.player-hosts', 'core.locale.time-zone')").run()
})

describe('a performance\'s video address (VL1)', () => {
  it('needs a kind, and refuses any address that is not a video on a switched-on host', async () => {
    const s = await show()
    const patch = (body: object) => req('PATCH', `/api/core/performances/${s.performanceId}`, body)
    expect((await patch({ videoUrl: YOUTUBE })).body).toMatchObject({ code: 'core.performance.video-kind-needed' })
    expect((await patch({ videoUrl: 'http://youtu.be/dQw4w9WgXcQ', videoKind: 'live' })).status).toBe(422)
    const lookalike = await patch({ videoUrl: 'https://www.youtube.com.evil.example/watch?v=dQw4w9WgXcQ', videoKind: 'live' })
    expect(lookalike.body).toMatchObject({ code: 'core.performance.video-host', reason: 'Use a YouTube, Vimeo or Cloudflare Stream address.' })
    // Cloudflare Stream is off until the theatre switches it on.
    expect((await patch({ videoUrl: STREAM, videoKind: 'recording' })).body).toMatchObject({ code: 'core.performance.video-host' })
    expect((await patch({ videoUrl: VIMEO, videoKind: 'recording' })).status).toBe(200)
    expect(await rows('SELECT video_url, video_kind FROM core_performances WHERE id = ?', s.performanceId)).toEqual([{ video_url: VIMEO, video_kind: 'recording' }])
  })

  it('keeps a stored address when its host is switched off, so other changes still save; clearing it clears the kind', async () => {
    const s = await show()
    expect((await req('PATCH', `/api/core/performances/${s.performanceId}`, { videoUrl: VIMEO, videoKind: 'live' })).status).toBe(200)
    await setting('core.video.player-hosts', ['youtube'])
    expect((await req('PATCH', `/api/core/performances/${s.performanceId}`, { label: 'Relaxed' })).status).toBe(200)
    expect((await req('PATCH', `/api/core/performances/${s.performanceId}`, { videoUrl: null })).status).toBe(200)
    expect(await rows('SELECT video_url, video_kind FROM core_performances WHERE id = ?', s.performanceId)).toEqual([{ video_url: null, video_kind: null }])
  })
})

describe('video-link-visibility (VL2)', () => {
  it('shows a livestream from doors until the end, and to staff before then', async () => {
    const s = await show()
    await req('PATCH', `/api/core/performances/${s.performanceId}`, { videoUrl: YOUTUBE, videoKind: 'live' })
    await placeAround(s.performanceId, -HOUR, 3 * HOUR)
    expect(await videoOf(s.slug)).toBeNull()
    expect(await videoOf(s.slug, admin)).toEqual({ kind: 'live', host: 'youtube', videoId: 'dQw4w9WgXcQ', playable: true })
    await placeAround(s.performanceId, HOUR / 4, 2 * HOUR)
    expect(await videoOf(s.slug)).toMatchObject({ kind: 'live', host: 'youtube' })
    await placeAround(s.performanceId, 4 * HOUR, -HOUR)
    expect(await videoOf(s.slug)).toBeNull()
  })

  it('shows a recording only once the performance has ended, and links only where its host is switched off', async () => {
    const s = await show()
    await req('PATCH', `/api/core/performances/${s.performanceId}`, { videoUrl: VIMEO, videoKind: 'recording' })
    await placeAround(s.performanceId, HOUR / 4, 2 * HOUR)
    expect(await videoOf(s.slug)).toBeNull()
    await placeAround(s.performanceId, 4 * HOUR, -HOUR)
    expect(await videoOf(s.slug)).toEqual({ kind: 'recording', host: 'vimeo', videoId: '76979871', playable: true })
    await setting('core.video.player-hosts', ['youtube'])
    expect(await videoOf(s.slug)).toMatchObject({ playable: false })
  })

  it('shows none for a cancelled performance, even to staff', async () => {
    const s = await show()
    await req('PATCH', `/api/core/performances/${s.performanceId}`, { videoUrl: YOUTUBE, videoKind: 'live' })
    const cancelled = await req('POST', `/api/core/performances/${s.performanceId}/cancel`, { reasonTermId: await term('core.cancel-reason', 'other') })
    expect(cancelled.status, JSON.stringify(cancelled.body)).toBe(200)
    expect(await videoOf(s.slug, admin)).toBeNull()
  })
})

describe('video-frame-policy (VL5)', () => {
  it('lists only the switched-on hosts\' player origins on a page with a player, and nothing elsewhere', async () => {
    const plain = await show()
    expect((await visitPage(`/whats-on/${plain.slug}`)).headers.get('content-security-policy')).toBeNull()
    const s = await show()
    await req('PATCH', `/api/core/performances/${s.performanceId}`, { videoUrl: YOUTUBE, videoKind: 'live' })
    const policy = (await visitPage(`/whats-on/${s.slug}`)).headers.get('content-security-policy')
    expect(policy).toBe("frame-src 'self' https://challenges.cloudflare.com https://www.youtube-nocookie.com")
    expect(policy).not.toContain('vimeo')
    expect((await visitPage('/whats-on')).headers.get('content-security-policy')).toBeNull()
    expect((await visitPage(`/venues/${s.slug}`)).headers.get('content-security-policy')).toBeNull()
    await setting('core.video.player-hosts', ['vimeo'])
    expect((await visitPage(`/whats-on/${s.slug}`)).headers.get('content-security-policy')).toBeNull()
  })
})
