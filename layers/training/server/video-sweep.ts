// Deleting uploaded videos (VD7, VD8; TR-57). The daily sweep reads unsettled videos from Stream again,
// then deletes a share of those nothing needs any more. A manager can delete one at once. Stream is
// called first; a row is marked deleted in the caller's unit, so a failed commit is put right next run.
import { all, nowMs, refuse, useSetting, type UnitView } from '#kit'
import { deleteStreamVideo, streamAccess, type StreamAccess } from './stream'
import { readFromStream, streamOrRefuse, VIDEO, type VideoRow } from './videos'

const SECOND = 1000 // not-policy: settings are whole seconds
const SHARE = 50 // not-policy: one run's share of Stream calls; the next run takes the rest
// An upload no published version ever used is deleted at the next run, but not before a day has passed,
// so a video uploaded in K10 and not yet saved into a section is not taken from under its author.
const UNSAVED_GRACE = 86_400_000 // not-policy: one day, so an unsaved upload survives the night's run

interface Doomed { id: string, courseId: string, streamUid: string }

// The versions whose lessons name each video, and which of them still need it: being prepared, live,
// or backing a current training record (VD7).
const REFS = `WITH refs AS (
    SELECT s.video_id AS video, n.id AS version, n.course_id AS course, n.number, n.status, n.published_at AS publishedAt
    FROM training_lesson_sections s JOIN training_course_steps p ON p.id = s.step_id JOIN training_course_versions n ON n.id = p.version_id
    WHERE s.video_id IS NOT NULL
  ),
  held AS (
    SELECT DISTINCT video FROM refs WHERE status IN ('in-preparation', 'live')
      OR EXISTS (SELECT 1 FROM training_records r WHERE r.version_id = refs.version AND r.status = 'awarded' AND (r.expires_at IS NULL OR r.expires_at > ?1))
  ),
  ended AS (
    SELECT video, max(max(
      coalesce((SELECT min(m.published_at) FROM training_course_versions m WHERE m.course_id = refs.course AND m.number > refs.number AND m.published_at IS NOT NULL), 0),
      coalesce((SELECT max(coalesce(r.ended_at, r.expires_at)) FROM training_records r WHERE r.version_id = refs.version), 0)
    )) AS at
    FROM refs WHERE publishedAt IS NOT NULL GROUP BY video
  )`

/** Videos no version needs: never published and a day old, or published and unused for delete-after. ?1 now, ?2 and ?3 the cut-offs. */
const UNUSED = `${REFS}
  SELECT v.id, v.course_id AS courseId, v.stream_uid AS streamUid FROM training_videos v LEFT JOIN ended e ON e.video = v.id
  WHERE v.status <> 'deleted' AND v.id NOT IN (SELECT video FROM held)
    AND CASE WHEN e.video IS NULL THEN v.uploaded_at <= ?2 ELSE e.at <= ?3 END
  ORDER BY v.uploaded_at, v.id LIMIT ${SHARE}`

/** Deletes each from Stream, then marks them deleted set-wise and audits each (VD7, VD8). */
async function deleteAll(unit: UnitView, access: StreamAccess, videos: Doomed[], why: 'unused' | 'asked'): Promise<void> {
  for (const v of videos) await deleteStreamVideo(access, v.streamUid)
  const at = nowMs()
  unit.add({
    sql: 'UPDATE training_videos SET status = \'deleted\', deleted_at = ?1 WHERE status <> \'deleted\' AND id IN (SELECT value FROM json_each(?2))',
    params: [at, JSON.stringify(videos.map(v => v.id))],
  })
  unit.audit(videos.map(v => ({ action: 'training.video.deleted', record: ['training.course', v.courseId] as const, detail: { video: v.id, why } })))
}

/** Reads a share of the videos still uploading or processing from Stream, so expired uploads fail (VD2). */
async function settleWaiting(unit: UnitView, access: StreamAccess): Promise<void> {
  const waiting = await all<VideoRow>(`${VIDEO} WHERE status IN ('uploading', 'processing') ORDER BY uploaded_at LIMIT ${SHARE}`)
  for (const w of waiting) await readFromStream(unit, access, w)
}

/** The daily sweep (VD7). Without the account and token nothing can be deleted, so nothing is. */
export async function sweepVideos(unit: UnitView, at: number): Promise<number> {
  const access = await streamAccess()
  if (!access) return 0
  await settleWaiting(unit, access)
  const keep = (await useSetting('training.videos.delete-after') as number) * SECOND
  const unused = await all<Doomed>(UNUSED, at, at - UNSAVED_GRACE, at - keep)
  if (unused.length) await deleteAll(unit, access, unused, 'unused')
  return unused.length
}

export interface VideoUse { status: string, versions: { number: number, status: string }[] }

/** The published versions whose lessons use a video, for the confirmation that names them (VD8). */
export async function videoUse(courseId: string, videoId: string): Promise<VideoUse> {
  const [video] = await all<{ status: string }>('SELECT status FROM training_videos WHERE id = ? AND course_id = ?', videoId, courseId)
  if (!video) refuse('training.video.not-found', 'There is no such video on this course.', { status: 404 })
  const versions = await all<{ number: number, status: string }>(`SELECT DISTINCT n.number, n.status FROM training_lesson_sections s
    JOIN training_course_steps p ON p.id = s.step_id JOIN training_course_versions n ON n.id = p.version_id
    WHERE s.video_id = ? AND n.published_at IS NOT NULL ORDER BY n.number`, videoId)
  return { status: video.status, versions }
}

/** VD8: a manager deletes a video at once. Where a published version uses it, they confirm first. */
export async function deleteVideoNow(unit: UnitView, courseId: string, videoId: string, options: { confirm?: boolean }): Promise<VideoUse> {
  const use = await videoUse(courseId, videoId)
  if (use.status === 'deleted') return use
  if (use.versions.length && !options.confirm) {
    refuse('training.video.confirm-needed', `Published versions use this video: ${use.versions.map(v => v.number).join(', ')}.`, { status: 422, fields: { confirm: 'required' } })
  }
  const access = await streamOrRefuse()
  const [row] = await all<Doomed>('SELECT id, course_id AS courseId, stream_uid AS streamUid FROM training_videos WHERE id = ?', videoId)
  await deleteAll(unit, access, [row!], 'asked')
  return { ...use, status: 'deleted' }
}
