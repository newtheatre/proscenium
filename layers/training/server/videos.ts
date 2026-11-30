// Lesson videos uploaded to the theatre's Cloudflare Stream (VD1 to VD6). The browser sends the file
// straight to Stream; Training keeps one row per video, reads its state from Stream when asked, refuses
// to publish a version whose video is not ready, and signs each viewer a short playback token.
import { all, credential, first, newId, nowMs, refuse, setCredential, useSetting, type Actor, type UnitView } from '#kit'
import type { VideoState } from '../shared/states'
import { createSigningKey, directUpload, storageMinutes, streamAccess, StreamError, streamVideo, type StreamAccess } from './stream'
import { signPlaybackToken, videoState, type ReadState, type SigningKey } from './video-playback'

const SECOND = 1000 // not-policy: settings are whole seconds
const UPLOAD_WINDOW = 3_600_000 // not-policy: VD1 fixes the upload address's life at one hour
const SIGNING_KEY = 'TRAINING_STREAM_SIGNING_KEY'

export interface VideoRow { id: string, courseId: string, streamUid: string, status: VideoState, failedReason: string | null, durationSeconds: number | null }
export const VIDEO = 'SELECT id, course_id AS courseId, stream_uid AS streamUid, status, failed_reason AS failedReason, duration_seconds AS durationSeconds FROM training_videos'

/** A video as a lesson shows it: its state, and a token to play it when it is ready and Stream is reachable. */
export interface VideoView { status: VideoState, reason: string | null, durationSeconds: number | null, signedToken: string | null }
export type LessonVideos = Record<string, VideoView>

const UNAVAILABLE = { status: 409, remedy: 'Set the Stream account and token on Training\'s Videos settings.' } // not-policy: HTTP status

/** The account and token, or a refusal that points to the Videos settings (VD5). */
export async function streamOrRefuse(): Promise<StreamAccess> {
  return await streamAccess() ?? refuse('training.video.unavailable', 'Uploading videos is not set up.', UNAVAILABLE)
}

/** Whether uploads are offered now (VD1): the account and token are both set. */
export async function uploadsOffered(): Promise<boolean> {
  return !!(await streamAccess())
}

async function heldKey(access: StreamAccess): Promise<SigningKey | null> {
  const saved = await credential(SIGNING_KEY)
  if (!saved) return null
  const key = JSON.parse(saved) as SigningKey
  return key.account === access.account ? key : null
}

/** The account's signing key, made through Stream on the first upload and kept, never shown (VD4). */
async function ensureSigningKey(unit: UnitView, actor: Actor, access: StreamAccess): Promise<void> {
  if (await heldKey(access)) return
  const made = await createSigningKey(access)
  const key: SigningKey = { account: access.account, id: made.id, jwk: made.jwk }
  await setCredential(unit, SIGNING_KEY, JSON.stringify(key), { by: actor.accountId ?? null })
}

/** VD1: a one-time upload address for a video of this course, and the row that follows it. */
export async function startUpload(unit: UnitView, actor: Actor, courseId: string): Promise<{ videoId: string, uploadUrl: string }> {
  const version = await first<{ id: string }>('SELECT id FROM training_course_versions WHERE course_id = ? AND status = \'in-preparation\'', courseId)
  if (!version) refuse('training.version-published', 'This version is published, so its lesson cannot be changed.', { status: 409, remedy: 'Start a new version to change the lesson.' })
  const access = await streamOrRefuse()
  await ensureSigningKey(unit, actor, access)
  const at = nowMs()
  const maxDurationSeconds = await useSetting('training.videos.max-duration') as number
  const upload = await directUpload(access, { maxDurationSeconds, expiresAt: at + UPLOAD_WINDOW })
  const id = newId('tvid')
  unit.add({
    sql: 'INSERT INTO training_videos (id, course_id, stream_uid, status, uploaded_by, uploaded_at) VALUES (?, ?, ?, \'uploading\', ?, ?)',
    params: [id, courseId, upload.uid, actor.accountId ?? null, at],
  })
  unit.audit({ action: 'training.video.uploaded', record: ['training.course', courseId], detail: { video: id } })
  return { videoId: id, uploadUrl: upload.uploadURL }
}

async function videoOrRefuse(courseId: string, videoId: string): Promise<VideoRow> {
  return await first<VideoRow>(`${VIDEO} WHERE id = ? AND course_id = ?`, videoId, courseId) ?? refuse('training.video.not-found', 'There is no such video on this course.', { status: 404 })
}

const settled = (status: VideoState) => status === 'ready' || status === 'failed' || status === 'deleted'

/** Writes what Stream now says of a video that had not settled; a row someone else moved meanwhile is left. */
function writeState(unit: UnitView, row: VideoRow, read: ReadState, at: number): void {
  if (read.status === row.status && read.durationSeconds === row.durationSeconds) return
  unit.add({
    sql: `UPDATE training_videos SET status = ?, failed_reason = ?, duration_seconds = ?, ready_at = CASE WHEN ? = 'ready' THEN ? ELSE ready_at END
      WHERE id = ? AND status = ?`,
    params: [read.status, read.reason, read.durationSeconds, read.status, at, row.id, row.status],
  })
}

export async function readFromStream(unit: UnitView, access: StreamAccess, row: VideoRow): Promise<ReadState> {
  const at = nowMs()
  const read = videoState(await streamVideo(access, row.streamUid), at)
  writeState(unit, row, read, at)
  return read
}

/** VD2: a video's state, read from Stream when it has not settled (K10 asks every five seconds), playable once ready. */
export async function checkVideo(unit: UnitView, courseId: string, videoId: string): Promise<VideoView> {
  const row = await videoOrRefuse(courseId, videoId)
  const access = await streamAccess()
  if (!settled(row.status) && !access) refuse('training.video.unavailable', 'Uploading videos is not set up.', UNAVAILABLE)
  const read = settled(row.status) ? { status: row.status, reason: row.failedReason, durationSeconds: row.durationSeconds } : await readFromStream(unit, access!, row)
  const sign = await signer(access)
  return { ...read, signedToken: read.status === 'ready' ? await sign(row.streamUid) : null }
}

/** Refuses a section that names a video not of this course, or one that is gone, or names two videos. */
export async function checkSectionVideos(courseId: string, sections: { videoId?: string | null, videoUrl?: string | null }[]): Promise<void> {
  if (sections.some(x => x.videoId && x.videoUrl)) refuse('training.section.two-videos', 'A section has either an uploaded video or a video address, not both.', { status: 422 })
  const ids = [...new Set(sections.flatMap(x => x.videoId ? [x.videoId] : []))]
  if (!ids.length) return
  const found = await all<{ id: string }>('SELECT id FROM training_videos WHERE course_id = ? AND status <> \'deleted\' AND id IN (SELECT value FROM json_each(?))', courseId, JSON.stringify(ids))
  if (found.length !== ids.length) refuse('training.section.video', 'A section names a video that is not one of this course\'s.', { status: 422, remedy: 'Upload the video again.' })
}

/**
 * TR-03 and VD3: before a version is published, every video in its lessons needs its caption note, and
 * every uploaded one is read again and must be ready. The first section that fails is named.
 */
export async function requireLessonVideos(unit: UnitView, versionId: string): Promise<void> {
  const bare = await first<{ title: string }>(`SELECT s.title FROM training_lesson_sections s JOIN training_course_steps p ON p.id = s.step_id
    WHERE p.version_id = ? AND (s.video_url IS NOT NULL OR s.video_id IS NOT NULL) AND trim(coalesce(s.video_caption_note, '')) = '' ORDER BY p.position, s.position`, versionId)
  if (bare) refuse('training.video.caption-note', `The video in "${bare.title}" needs a note saying where its captions are.`, { status: 422, remedy: 'Add the caption note in the lesson editor.' })
  const rows = await all<VideoRow & { section: string }>(`SELECT v.id, v.course_id AS courseId, v.stream_uid AS streamUid, v.status, v.failed_reason AS failedReason,
      v.duration_seconds AS durationSeconds, s.title AS section
    FROM training_lesson_sections s JOIN training_course_steps p ON p.id = s.step_id JOIN training_videos v ON v.id = s.video_id
    WHERE p.version_id = ? AND v.status <> 'ready' ORDER BY p.position, s.position`, versionId)
  if (!rows.length) return
  const access = await streamAccess()
  for (const row of rows) {
    const status = !access || settled(row.status) ? row.status : (await readFromStream(unit, access, row)).status
    if (status !== 'ready') {
      refuse('training.video.not-ready', `The video in "${row.section}" is not ready to play yet.`, { status: 422, remedy: status === 'failed' || status === 'deleted' ? 'Upload the video again.' : 'Wait for it to finish processing, then publish.' })
    }
  }
}

/** Signs this viewer a token for one video, or answers null where Stream cannot play it now (VD4, VD5). */
async function signer(access: StreamAccess | null): Promise<(uid: string) => Promise<string | null>> {
  const hosts = await useSetting('core.video.player-hosts') as string[]
  const key = access && hosts.includes('stream') ? await heldKey(access) : null
  if (!key) return async () => null
  const expiresAt = nowMs() + (await useSetting('training.videos.playback-for') as number) * SECOND
  return uid => signPlaybackToken(key, uid, expiresAt)
}

/** The lesson's videos, each with a playback token for this viewer when it is ready (VD4, VD5). */
export async function lessonVideos(videoIds: (string | null)[]): Promise<LessonVideos> {
  const ids = [...new Set(videoIds.filter((x): x is string => !!x))]
  if (!ids.length) return {}
  const rows = await all<VideoRow>(`${VIDEO} WHERE id IN (SELECT value FROM json_each(?))`, JSON.stringify(ids))
  const sign = await signer(await streamAccess())
  const out: LessonVideos = {}
  for (const row of rows) {
    out[row.id] = { status: row.status, reason: row.failedReason, durationSeconds: row.durationSeconds, signedToken: row.status === 'ready' ? await sign(row.streamUid) : null }
  }
  return out
}

/** VD9: what the account stores, or why it cannot be read. Stream's answer is never cached here. */
export async function videoUsage(): Promise<{ state: 'not-set-up' | 'unreachable' | 'read', minutes: number | null, videos: number | null }> {
  const access = await streamAccess()
  if (!access) return { state: 'not-set-up', minutes: null, videos: null }
  try {
    const usage = await storageMinutes(access)
    return { state: 'read', minutes: Math.round(usage.minutes), videos: usage.videos }
  }
  catch (e) {
    if (e instanceof StreamError) return { state: 'unreachable', minutes: null, videos: null }
    throw e
  }
}
