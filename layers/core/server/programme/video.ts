// A performance's video (C-64): checked against the switched-on hosts when it is set (VL1), and shown
// to the public only in its window (VL2). The player address is built from the parsed id.
import { refuse, useSetting } from '#kit'
import { parseVideo, VIDEO_HOSTS, type VideoHost } from '../../shared/video'

export type VideoKind = 'live' | 'recording'

/** A video as a page shows it: whether it plays here, or only links to the host (a host switched off). */
export interface ShownVideo { kind: VideoKind, host: VideoHost, videoId: string, playable: boolean }

export const playerHosts = async (): Promise<string[]> => await useSetting('core.video.player-hosts') as string[]

/** VL1: an address needs a kind, and must be a video on a switched-on host. */
export async function checkVideo(url: string | null, kind: VideoKind | null): Promise<void> {
  if (url === null) return
  if (kind === null) refuse('core.performance.video-kind-needed', 'Say whether the video is a livestream or a recording.', { status: 422, fields: { videoKind: 'Choose livestream or recording.' } })
  if (!parseVideo(url, await playerHosts()))
    refuse('core.performance.video-host', 'Use a YouTube, Vimeo or Cloudflare Stream address.', { status: 422, fields: { videoUrl: 'Use a YouTube, Vimeo or Cloudflare Stream address' } })
}

export interface VideoRow {
  video_url: string | null
  video_kind: VideoKind | null
  state: string
  doors_at: number | null
  starts_at: number
  ends_at: number
}

/** VL2: live from doors (or open-from) to the end, a recording from the end on; staff see it sooner. A cancelled one shows none. */
export function shownVideo(row: VideoRow, at: { now: number, staff: boolean, hosts: readonly string[] }): ShownVideo | null {
  if (!row.video_url || !row.video_kind || row.state === 'cancelled') return null
  const parsed = parseVideo(row.video_url, VIDEO_HOSTS)
  if (!parsed) return null
  const from = row.video_kind === 'live' ? row.doors_at ?? row.starts_at : row.ends_at
  const until = row.video_kind === 'live' ? row.ends_at : Infinity
  if (!at.staff && (at.now < from || at.now >= until)) return null
  return { kind: row.video_kind, ...parsed, playable: at.hosts.includes(parsed.host) }
}
