// C-64: a performance's livestream or recording. VL1 at the write: https, at most 500 characters, a
// kind with it, and a video on a host switched on in core.video.player-hosts. VL2 at the read.
import { sql } from 'drizzle-orm'
import { refuse, useSetting } from '#kit'
import type { UnitView } from '#kit'
import { parseVideo, type VideoHost, type VideoKind } from '../../shared/video'
import { CHANGED, performanceRow, record } from './performances'

export interface VideoInput { videoUrl: string | null, videoKind: VideoKind | null }

/** The hosts switched on now. */
export const playerHosts = async () => await useSetting('core.video.player-hosts') as VideoHost[]

/** Sets or clears the video. A cancelled performance shows none, so it takes none. */
export async function setPerformanceVideo(unit: UnitView, id: string, input: VideoInput): Promise<void> {
  const row = await performanceRow(id)
  if (row.state === 'cancelled') refuse('core.performance.cancelled', 'A cancelled performance shows no video.', { status: 409 })
  if (input.videoUrl) {
    if (!input.videoKind) refuse('core.performance.video-kind', 'Say whether it is a livestream or a recording.', { status: 422, fields: { videoKind: 'Choose one.' } })
    const parsed = parseVideo(input.videoUrl)
    if (!parsed || !(await playerHosts()).includes(parsed.host))
      refuse('core.performance.video-host', 'Use a YouTube, Vimeo or Cloudflare Stream address.', { status: 422, fields: { videoUrl: 'Use a YouTube, Vimeo or Cloudflare Stream address.' }, remedy: 'Only the hosts switched on in the programme settings can play here.' })
  }
  const url = input.videoUrl?.trim() || null
  const kind = url ? input.videoKind : null
  unit.add(sql`UPDATE core_performances SET video_url = ${url}, video_kind = ${kind} WHERE id = ${id} AND state = ${row.state}`).expect(1, CHANGED)
  unit.audit({ action: 'update', record: record(id), detail: { video: url ? kind : 'removed' } })
}

/** VL2: a live link from doors (or open-from) to the end; a recording from the end on. */
export function videoShowing(p: { video_kind: VideoKind | null, doors_at: number | null, starts_at: number, ends_at: number, state: string }, now: number): boolean {
  if (p.state === 'cancelled' || !p.video_kind) return false
  return p.video_kind === 'live' ? now >= (p.doors_at ?? p.starts_at) && now < p.ends_at : now >= p.ends_at
}
