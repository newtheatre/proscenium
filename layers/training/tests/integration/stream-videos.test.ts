// Uploaded lesson videos (TR-55, TR-56; VD1 to VD6, VD9): Stream is faked at its API, so these show
// what Training asks of it, what it keeps, and what each viewer is given.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { advanceClock, changeSetting, createUnit, nowMs, useSetting, type Actor } from '#kit'
import { deliver, inContext, rows, saveKey } from '../../../../tests/integration/helpers'
import { eraseAccount } from '../../../core/server/identity/erasure'
import { setStreamFetch } from '../../server/stream'
import sweep from '../../server/tasks/sweep-videos'
import { MANAGER, ready, req, someone } from './stage'

const ACCOUNT = 'c0ffee00c0ffee00c0ffee00c0ffee00'
interface Fake { state: string, readyToStream?: boolean, duration?: number, uploadExpiry?: string }
let stream: Map<string, Fake>
let calls: { method: string, path: string, body: any }[]
let made = 0
let jwk = ''

const answer = (result: unknown, status = 200) => new Response(JSON.stringify({ success: status < 300, errors: status < 300 ? [] : [{ code: 10000 }], result }), { status })

beforeEach(async () => {
  await ready()
  stream = new Map()
  calls = []
  if (!jwk) {
    const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']) as CryptoKeyPair
    jwk = btoa(JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey)))
  }
  setStreamFetch(async (input, init) => {
    const path = new URL(input).pathname.replace(`/client/v4/accounts/${ACCOUNT}/stream`, '')
    const method = init?.method ?? 'GET'
    calls.push({ method, path, body: init?.body ? JSON.parse(String(init.body)) : null })
    if (method === 'POST' && path === '/direct_upload') {
      const uid = (++made).toString(16).padStart(32, '0')
      stream.set(uid, { state: 'pendingupload' })
      return answer({ uid, uploadURL: `https://upload.videodelivery.net/${uid}` })
    }
    if (method === 'POST' && path === '/keys') return answer({ id: 'key-1', jwk })
    if (path === '/storage-usage') return answer({ totalStorageMinutes: 12.4, videoCount: 3 })
    if (method === 'DELETE') return stream.delete(path.slice(1)) ? answer(null) : answer(null, 404)
    const video = stream.get(path.slice(1))
    return video ? answer({ uid: path.slice(1), status: { state: video.state }, readyToStream: video.readyToStream, duration: video.duration, uploadExpiry: video.uploadExpiry }) : answer(null, 404)
  })
})
afterEach(() => setStreamFetch())

async function setAccount(account: string | null) {
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'training.videos.stream-account', account, { reason: 'test' })
    await unit.commit()
  })
}
async function switchOn() {
  await setAccount(ACCOUNT)
  await saveKey('TRAINING_STREAM_TOKEN', 'stream-token-for-tests-only')
  await deliver()
}

async function draft(manager: Actor) {
  const made = await req(manager, 'POST', '/api/training/courses', { title: `Videos ${Math.random().toString(36).slice(2, 8)}`, expires: false })
  const steps = await req(manager, 'PUT', `/api/training/courses/${made.body.courseId}/steps`, { steps: [{ kind: 'lesson', title: 'The flys' }] })
  const courseId = made.body.courseId as string
  const stepId = steps.body.stepIds[0] as string
  return { courseId, stepId, sections: `/api/training/courses/${courseId}/steps/${stepId}/sections` }
}
const streamUid = async (videoId: string) => (await rows<{ stream_uid: string }>('SELECT stream_uid FROM training_videos WHERE id = ?', videoId))[0]!.stream_uid
async function readyVideo(manager: Actor, courseId: string) {
  const upload = await req(manager, 'POST', `/api/training/courses/${courseId}/videos`, {})
  expect(upload.status, JSON.stringify(upload.body)).toBe(200)
  stream.set(await streamUid(upload.body.videoId), { state: 'ready', readyToStream: true, duration: 95 })
  await req(manager, 'POST', `/api/training/courses/${courseId}/videos/${upload.body.videoId}/check`, {})
  return upload.body.videoId as string
}
const section = (videoId: string) => ({ kind: 'content', title: 'Watch the fly floor', body: 'Then try it.', videoId, videoCaptionNote: 'Captions are in English.' })

describe('uploading a video (VD1, VD9; video-upload-direct)', () => {
  it('refuses, and offers no upload, without the account and token', async () => {
    const manager = await someone(MANAGER)
    const { courseId, sections } = await draft(manager)
    expect((await req(manager, 'GET', sections)).body.uploads).toBe(false)
    expect((await req(manager, 'POST', `/api/training/courses/${courseId}/videos`, {})).body.code).toBe('training.video.unavailable')
    await setAccount(ACCOUNT)
    expect((await req(manager, 'POST', `/api/training/courses/${courseId}/videos`, {})).body.code).toBe('training.video.unavailable')
    expect((await req(await someone(['training.settings.manage']), 'GET', '/api/training/videos/usage')).body).toEqual({ state: 'not-set-up', minutes: null, videos: null })
    expect(calls).toEqual([])
  })

  it('asks Stream for a one-time signed-only address, writes one uploading row, and never receives the file', async () => {
    await switchOn()
    const manager = await someone(MANAGER)
    const { courseId, sections } = await draft(manager)
    expect((await req(manager, 'GET', sections)).body.uploads).toBe(true)
    const upload = await req(manager, 'POST', `/api/training/courses/${courseId}/videos`, {})
    expect(upload.status, JSON.stringify(upload.body)).toBe(200)
    expect(upload.body.uploadUrl).toMatch(/^https:\/\/upload\.videodelivery\.net\//)
    const asked = calls.find(c => c.path === '/direct_upload')!
    expect(asked.body).toMatchObject({ maxDurationSeconds: 1800, requireSignedURLs: true })
    expect(Date.parse(asked.body.expiry) - Date.UTC(2026, 10, 24, 10)).toBe(3_600_000)
    expect(calls.filter(c => c.path === '/keys')).toHaveLength(1)
    expect(await rows('SELECT status, course_id FROM training_videos WHERE id = ?', upload.body.videoId)).toEqual([{ status: 'uploading', course_id: courseId }])
    expect(await rows('SELECT detail FROM core_audit WHERE record_id = ? AND ability = \'training.video.uploaded\'', courseId)).toEqual([{ detail: JSON.stringify({ video: upload.body.videoId }) }])
    // The signing key is made once and kept.
    await req(manager, 'POST', `/api/training/courses/${courseId}/videos`, {})
    expect(calls.filter(c => c.path === '/keys')).toHaveLength(1)
    expect((await req(await someone(['training.settings.manage']), 'GET', '/api/training/videos/usage')).body).toEqual({ state: 'read', minutes: 12, videos: 3 })
  })

  it('follows the state Stream reports, and fails an address left unused past its hour', async () => {
    await switchOn()
    const manager = await someone(MANAGER)
    const { courseId } = await draft(manager)
    const upload = await req(manager, 'POST', `/api/training/courses/${courseId}/videos`, {})
    const check = () => req(manager, 'POST', `/api/training/courses/${courseId}/videos/${upload.body.videoId}/check`, {})
    const uid = await streamUid(upload.body.videoId)
    expect((await check()).body.status).toBe('uploading')
    stream.set(uid, { state: 'inprogress' })
    expect((await check()).body.status).toBe('processing')
    stream.set(uid, { state: 'ready', readyToStream: true, duration: 95 })
    const done = await check()
    expect(done.body).toMatchObject({ status: 'ready', durationSeconds: 95 })
    expect(done.body.signedToken).toEqual(expect.any(String))
    const late = await req(manager, 'POST', `/api/training/courses/${courseId}/videos`, {})
    stream.set(await streamUid(late.body.videoId), { state: 'pendingupload', uploadExpiry: new Date(Date.UTC(2026, 10, 24, 9)).toISOString() })
    expect((await req(manager, 'POST', `/api/training/courses/${courseId}/videos/${late.body.videoId}/check`, {})).body).toMatchObject({ status: 'failed', reason: 'expired' })
  })

  it('switches Stream on in the player hosts when the account is saved', async () => {
    await setAccount(null)
    await inContext(async () => {
      const unit = createUnit()
      await changeSetting(unit.view(), 'core.video.player-hosts', ['youtube', 'vimeo'], { reason: 'test' })
      await unit.commit()
    })
    await deliver()
    expect(await inContext(() => useSetting('core.video.player-hosts'))).toEqual(['youtube', 'vimeo'])
    await switchOn()
    expect(await inContext(() => useSetting('core.video.player-hosts'))).toEqual(['youtube', 'vimeo', 'stream'])
  })
})

describe('publishing and playing (VD3 to VD6)', () => {
  it('refuses to publish a video that is not ready, naming the section, or one without its caption note (video-not-ready)', async () => {
    await switchOn()
    const manager = await someone(MANAGER)
    const { courseId, sections } = await draft(manager)
    const upload = await req(manager, 'POST', `/api/training/courses/${courseId}/videos`, {})
    stream.set(await streamUid(upload.body.videoId), { state: 'inprogress' })
    expect((await req(manager, 'PUT', sections, { sections: [section(upload.body.videoId)] })).status).toBe(200)
    const refused = await req(manager, 'POST', `/api/training/courses/${courseId}/publish`, {})
    expect(refused.body.code).toBe('training.video.not-ready')
    expect(refused.body.reason ?? refused.body.message).toContain('Watch the fly floor')
    expect((await req(manager, 'PUT', sections, { sections: [{ ...section(upload.body.videoId), videoCaptionNote: null }] })).status).toBe(200)
    expect((await req(manager, 'POST', `/api/training/courses/${courseId}/publish`, {})).body.code).toBe('training.video.caption-note')
  })

  it('refuses a section naming another course\'s video, or a video and an address together', async () => {
    await switchOn()
    const manager = await someone(MANAGER)
    const mine = await draft(manager)
    const theirs = await draft(manager)
    const video = await readyVideo(manager, theirs.courseId)
    expect((await req(manager, 'PUT', mine.sections, { sections: [section(video)] })).body.code).toBe('training.section.video')
    const own = await readyVideo(manager, mine.courseId)
    expect((await req(manager, 'PUT', mine.sections, { sections: [{ ...section(own), videoUrl: 'https://videos.example/x' }] })).body.code).toBe('training.section.two-videos')
  })

  it('gives a token to whoever may open the lesson and refuses anyone else (video-playback-gated)', async () => {
    await switchOn()
    const manager = await someone(MANAGER)
    const { courseId, stepId, sections } = await draft(manager)
    const video = await readyVideo(manager, courseId)
    await req(manager, 'PUT', sections, { sections: [section(video)] })
    const published = await req(manager, 'POST', `/api/training/courses/${courseId}/publish`, {})
    expect(published.status, JSON.stringify(published.body)).toBe(200)
    const lesson = `/api/training/courses/${courseId}/steps/${stepId}/lesson`
    for (const who of [await someone(['training.course.view']), await someone(['training.sign-off.record']), manager]) {
      const seen = await req(who, 'GET', lesson)
      expect(seen.status).toBe(200)
      const token = seen.body.videos[video].signedToken as string
      const payload = JSON.parse(atob(token.split('.')[1]!.replaceAll('-', '+').replaceAll('_', '/')))
      expect(payload).toEqual({ sub: await streamUid(video), kid: 'key-1', exp: Date.UTC(2026, 10, 24, 12) / 1000 })
    }
    expect((await req(await someone([]), 'GET', lesson)).status).toBe(403)
  })

  it('shows the video as unavailable without the token, and the lesson can still be finished (video-unavailable)', async () => {
    await switchOn()
    const manager = await someone(MANAGER)
    const { courseId, stepId, sections } = await draft(manager)
    const video = await readyVideo(manager, courseId)
    const saved = await req(manager, 'PUT', sections, { sections: [section(video)] })
    await req(manager, 'POST', `/api/training/courses/${courseId}/publish`, {})
    await saveKey('TRAINING_STREAM_TOKEN', null)
    const learner = await someone(['training.course.view'])
    const lesson = await req(learner, 'GET', `/api/training/courses/${courseId}/steps/${stepId}/lesson`)
    expect(lesson.body.videos[video]).toMatchObject({ status: 'ready', signedToken: null })
    const reached = await req(learner, 'POST', `/api/training/courses/${courseId}/steps/${stepId}/sections/${saved.body.sectionIds[0]}/reached`, {})
    expect(reached.status, JSON.stringify(reached.body)).toBe(200)
    expect(reached.body.done).toBe(true)
  })

  it('keeps a carried section\'s video, and a changed section takes a new upload of its own (video-carry)', async () => {
    await switchOn()
    const manager = await someone(MANAGER)
    const { courseId, sections } = await draft(manager)
    const first = await readyVideo(manager, courseId)
    await req(manager, 'PUT', sections, { sections: [section(first)] })
    await req(manager, 'POST', `/api/training/courses/${courseId}/publish`, {})
    await req(manager, 'POST', `/api/training/courses/${courseId}/versions`, {})
    const course = await req(manager, 'GET', `/api/training/courses/${courseId}`)
    const nextSections = `/api/training/courses/${courseId}/steps/${course.body.preparing.steps[0].id}/sections`
    const carried = (await req(manager, 'GET', nextSections)).body.sections[0]
    expect(carried).toMatchObject({ videoId: first, carried: true })
    const second = await readyVideo(manager, courseId)
    expect((await req(manager, 'PUT', nextSections, { sections: [{ ...section(second), id: carried.id, changed: true }] })).status).toBe(200)
    expect((await req(manager, 'GET', nextSections)).body.sections[0]).toMatchObject({ videoId: second, carried: false })
    expect(await rows('SELECT status FROM training_videos WHERE id = ?', first)).toEqual([{ status: 'ready' }])
  })
})

async function publishWith(manager: Actor, courseId: string, sections: string, videoId: string, changeKind?: string) {
  expect((await req(manager, 'PUT', sections, { sections: [section(videoId)] })).status).toBe(200)
  const published = await req(manager, 'POST', `/api/training/courses/${courseId}/publish`, changeKind ? { changeKind } : {})
  expect(published.status, JSON.stringify(published.body)).toBe(200)
}
async function nextVersion(manager: Actor, courseId: string) {
  await req(manager, 'POST', `/api/training/courses/${courseId}/versions`, {})
  const course = await req(manager, 'GET', `/api/training/courses/${courseId}`)
  return `/api/training/courses/${courseId}/steps/${course.body.preparing.steps[0].id}/sections`
}
async function runSweep() {
  await inContext(async () => {
    const unit = createUnit()
    await sweep(unit.view(), { dueAt: nowMs() })
    await unit.commit()
  })
}
const statusOf = async (id: string) => (await rows<{ status: string }>('SELECT status FROM training_videos WHERE id = ?', id))[0]!.status
const DAY_MS = 86_400_000

describe('deleting videos (TR-57; VD7, VD8)', () => {
  it('deletes only what nothing needs, and only after delete-after; a video backing a current record stays (video-delete-unreferenced)', async () => {
    await switchOn()
    const manager = await someone(MANAGER)
    // A replaced version's video, needed by no one.
    const plain = await draft(manager)
    const replaced = await readyVideo(manager, plain.courseId)
    await publishWith(manager, plain.courseId, plain.sections, replaced)
    const plainNext = await nextVersion(manager, plain.courseId)
    const current = await readyVideo(manager, plain.courseId)
    // An upload never saved into a section.
    const unsaved = (await req(manager, 'POST', `/api/training/courses/${plain.courseId}/videos`, {})).body.videoId as string
    await publishWith(manager, plain.courseId, plainNext, current, 'records-stand')
    // A replaced version's video that a current training record was awarded under.
    const held = await draft(manager)
    const backing = await readyVideo(manager, held.courseId)
    const saved = await req(manager, 'PUT', held.sections, { sections: [section(backing)] })
    await req(manager, 'POST', `/api/training/courses/${held.courseId}/publish`, {})
    const learner = await someone(['training.course.view'])
    const finished = await req(learner, 'POST', `/api/training/courses/${held.courseId}/steps/${held.stepId}/sections/${saved.body.sectionIds[0]}/reached`, {})
    expect(finished.body.recordId).toEqual(expect.any(String))
    const heldNext = await nextVersion(manager, held.courseId)
    await publishWith(manager, held.courseId, heldNext, await readyVideo(manager, held.courseId), 'records-stand')

    await runSweep()
    expect([await statusOf(replaced), await statusOf(unsaved), await statusOf(current), await statusOf(backing)]).toEqual(['ready', 'uploading', 'ready', 'ready'])
    await inContext(async () => advanceClock(2 * DAY_MS))
    await runSweep()
    expect(await statusOf(unsaved)).toBe('deleted')
    expect(await statusOf(replaced)).toBe('ready')
    await inContext(async () => advanceClock(90 * DAY_MS))
    const before = calls.filter(c => c.method === 'DELETE').length
    await runSweep()
    expect([await statusOf(replaced), await statusOf(current), await statusOf(backing)]).toEqual(['deleted', 'ready', 'ready'])
    expect(calls.filter(c => c.method === 'DELETE').map(c => c.path).slice(before)).toEqual([`/${await streamUid(replaced)}`])
    expect(await rows('SELECT detail FROM core_audit WHERE ability = \'training.video.deleted\' AND detail LIKE ?', `%${replaced}%`)).toEqual([{ detail: JSON.stringify({ video: replaced, why: 'unused' }) }])
  })

  it('deletes at once when asked, confirming first where a published version uses it (video-delete-now)', async () => {
    await switchOn()
    const manager = await someone(MANAGER)
    const { courseId, stepId, sections } = await draft(manager)
    const video = await readyVideo(manager, courseId)
    await publishWith(manager, courseId, sections, video)
    expect((await req(manager, 'GET', `/api/training/courses/${courseId}/videos/${video}`)).body).toEqual({ status: 'ready', versions: [{ number: 1, status: 'live' }] })
    const path = `/api/training/courses/${courseId}/videos/${video}/delete`
    expect((await req(manager, 'POST', path, {})).body.code).toBe('training.video.confirm-needed')
    expect(stream.has(await streamUid(video))).toBe(true)
    expect((await req(manager, 'POST', path, { confirm: true })).body.status).toBe('deleted')
    expect(stream.has(await streamUid(video))).toBe(false)
    const lesson = await req(await someone(['training.course.view']), 'GET', `/api/training/courses/${courseId}/steps/${stepId}/lesson`)
    expect(lesson.body.videos[video]).toMatchObject({ status: 'deleted', signedToken: null })
    // A video only a draft uses needs no confirmation.
    await nextVersion(manager, courseId)
    const draftOnly = await readyVideo(manager, courseId)
    expect((await req(manager, 'POST', `/api/training/courses/${courseId}/videos/${draftOnly}/delete`, {})).body.status).toBe('deleted')
  })

  it('keeps the video when the person who uploaded it is erased (erasure-walk)', async () => {
    await switchOn()
    const manager = await someone(MANAGER)
    const { courseId } = await draft(manager)
    const video = await readyVideo(manager, courseId)
    await inContext(() => eraseAccount(manager.accountId!))
    expect(await rows('SELECT v.status, a.anonymised_at IS NOT NULL AS gone FROM training_videos v JOIN core_accounts a ON a.id = v.uploaded_by WHERE v.id = ?', video)).toEqual([{ status: 'ready', gone: 1 }])
  })
})
