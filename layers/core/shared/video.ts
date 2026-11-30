// C-64's video hosts (VL1): a stored address is only ever turned into { host, videoId }, and the
// player and watch addresses are built from those, never from the stored text.
export const VIDEO_HOSTS = ['youtube', 'vimeo', 'stream'] as const
export type VideoHost = typeof VIDEO_HOSTS[number]
export const VIDEO_KINDS = ['live', 'recording'] as const
export type VideoKind = typeof VIDEO_KINDS[number]

/** A video to play: a parsed address, or a per-viewer Stream token a module mints (never stored or parsed). */
export type VideoSource = { host: VideoHost, videoId: string } | { host: 'stream', signedToken: string }

const YOUTUBE_ID = /^[\w-]{11}$/
const STREAM_ID = /^[a-f0-9]{32}$/
const YOUTUBE_HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com']

function youtube(url: URL): string | null {
  if (url.hostname === 'youtu.be') return url.pathname.slice(1)
  if (!YOUTUBE_HOSTS.includes(url.hostname)) return null
  if (url.pathname === '/watch') return url.searchParams.get('v')
  const [, kind, id] = url.pathname.split('/')
  return ['live', 'embed', 'shorts'].includes(kind ?? '') ? id ?? null : null
}

function vimeo(url: URL): string | null {
  const path = url.pathname.split('/').filter(Boolean)
  const parts = url.hostname === 'player.vimeo.com' && path[0] === 'video'
    ? [path[1], url.searchParams.get('h')]
    : ['vimeo.com', 'www.vimeo.com'].includes(url.hostname) ? [path[0], path[1]] : []
  const [id, hash] = parts
  if (!id || !/^\d{1,12}$/.test(id)) return null
  return hash && /^[a-f0-9]{6,20}$/.test(hash) ? `${id}/${hash}` : id
}

function stream(url: URL): string | null {
  const known = url.hostname === 'iframe.videodelivery.net' || url.hostname === 'watch.cloudflarestream.com' || /^customer-[a-z0-9]+\.cloudflarestream\.com$/.test(url.hostname)
  const id = url.pathname.split('/').filter(Boolean)[0]
  return known && id ? id : null
}

/** The host and id of a video address, or null for anything that is not one (VL1). */
export function parseVideo(address: string): { host: VideoHost, videoId: string } | null {
  let url: URL
  try {
    url = new URL(address.trim())
  }
  catch {
    return null
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
  const y = youtube(url)
  if (y !== null) return YOUTUBE_ID.test(y) ? { host: 'youtube', videoId: y } : null
  const v = vimeo(url)
  if (v) return { host: 'vimeo', videoId: v }
  const s = stream(url)
  return s && STREAM_ID.test(s) ? { host: 'stream', videoId: s } : null
}

/** The origin each host's player is framed from, for the page's frame list (VL5). */
export const PLAYER_ORIGINS: Record<VideoHost, string> = {
  youtube: 'https://www.youtube-nocookie.com',
  vimeo: 'https://player.vimeo.com',
  stream: 'https://iframe.videodelivery.net',
}

/** The framed player's address: YouTube without cookies, Vimeo with do-not-track (VL1). Never autoplays. */
export function playerUrl(source: VideoSource): string {
  if ('signedToken' in source) return `${PLAYER_ORIGINS.stream}/${encodeURIComponent(source.signedToken)}`
  if (source.host === 'youtube') return `${PLAYER_ORIGINS.youtube}/embed/${source.videoId}`
  if (source.host === 'vimeo') {
    const [id, hash] = source.videoId.split('/')
    return `${PLAYER_ORIGINS.vimeo}/video/${id}?dnt=1${hash ? `&h=${hash}` : ''}`
  }
  return `${PLAYER_ORIGINS.stream}/${source.videoId}`
}

/** Where the video can be watched on its host, linked beneath the player always (VL3). */
export function watchUrl(source: { host: VideoHost, videoId: string }): string {
  if (source.host === 'youtube') return `https://www.youtube.com/watch?v=${source.videoId}`
  if (source.host === 'vimeo') return `https://vimeo.com/${source.videoId}`
  return `https://watch.cloudflarestream.com/${source.videoId}`
}

/** VL5: the frame-src a page with these hosts' players sends, or null when it shows none. */
export function frameSources(hosts: VideoHost[]): string | null {
  const frames = [...new Set(hosts.map(h => PLAYER_ORIGINS[h]))]
  return frames.length ? `frame-src 'self' ${frames.join(' ')}` : null
}
