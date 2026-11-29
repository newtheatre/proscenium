// A performance's video (C-64, VL1): a stored address parsed to a host and an id, and the player and
// watch addresses built from that id alone, never from the stored text.
export const VIDEO_HOSTS = ['youtube', 'vimeo', 'stream'] as const
export type VideoHost = typeof VIDEO_HOSTS[number]

/** What the player plays: a parsed address, or a per-viewer Stream token a module mints (never stored). */
export type VideoSource = { host: VideoHost, videoId: string } | { host: 'stream', signedToken: string }

const YOUTUBE = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com'])
const YOUTUBE_ID = /^[\w-]{11}$/ // not-policy: YouTube's id shape
const VIMEO = new Set(['vimeo.com', 'www.vimeo.com', 'player.vimeo.com'])
const STREAM_ID = /^[0-9a-f]{32}$/ // not-policy: Stream's video uid shape
const STREAM_CUSTOMER = /^customer-([a-z0-9]+)\.cloudflarestream\.com$/
const STREAM_PLAIN = new Set(['iframe.videodelivery.net', 'watch.videodelivery.net', 'watch.cloudflarestream.com', 'iframe.cloudflarestream.com'])
const TOKEN = /^[\w-]+\.[\w-]+\.[\w-]+$/ // not-policy: a signed token's three parts

/** Each host's player origins, for the page's content-security frame list (VL5). */
export const PLAYER_ORIGINS: Record<VideoHost, readonly string[]> = {
  youtube: ['https://www.youtube-nocookie.com'],
  vimeo: ['https://player.vimeo.com', 'https://vimeo.com'],
  stream: ['https://*.cloudflarestream.com', 'https://iframe.videodelivery.net'],
}

function url(text: string): URL | null {
  if (!text.startsWith('https://')) return null
  try {
    const u = new URL(text)
    return u.protocol === 'https:' && !u.username && !u.password && !u.port ? u : null
  }
  catch {
    return null
  }
}

function youtube(u: URL): string | null {
  const parts = u.pathname.split('/').filter(Boolean)
  const id = u.hostname === 'youtu.be'
    ? parts[0]
    : parts[0] === 'watch' && parts.length === 1 ? u.searchParams.get('v') : ['live', 'embed', 'shorts'].includes(parts[0] ?? '') ? parts[1] : null
  return id && YOUTUBE_ID.test(id) ? id : null
}

function vimeo(u: URL): string | null {
  const parts = u.pathname.split('/').filter(Boolean)
  if (u.hostname === 'player.vimeo.com') {
    const hash = u.searchParams.get('h')
    if (parts[0] !== 'video' || !/^\d+$/.test(parts[1] ?? '')) return null
    return hash && /^[0-9a-f]+$/.test(hash) ? `${parts[1]}:${hash}` : parts[1]!
  }
  if (parts[0] === 'event' && /^\d+$/.test(parts[1] ?? '')) return `event:${parts[1]}`
  if (!/^\d+$/.test(parts[0] ?? '')) return null
  return parts[1] && /^[0-9a-f]+$/.test(parts[1]) ? `${parts[0]}:${parts[1]}` : parts[0]!
}

function streamOf(u: URL): string | null {
  const customer = STREAM_CUSTOMER.exec(u.hostname)?.[1]
  if (!customer && !STREAM_PLAIN.has(u.hostname)) return null
  const id = u.pathname.split('/').filter(Boolean)[0] ?? ''
  if (!STREAM_ID.test(id)) return null
  return customer ? `${customer}:${id}` : id
}

/** The host and id of a stored address, or null where it is not a video on one of `hosts` (VL1). */
export function parseVideo(text: string, hosts: readonly string[]): { host: VideoHost, videoId: string } | null {
  const u = url(text.trim())
  if (!u) return null
  const host = u.hostname.toLowerCase()
  const found: [VideoHost, string | null] | null = YOUTUBE.has(host) || host === 'youtu.be'
    ? ['youtube', youtube(u)]
    : VIMEO.has(host) ? ['vimeo', vimeo(u)] : STREAM_CUSTOMER.test(host) || STREAM_PLAIN.has(host) ? ['stream', streamOf(u)] : null
  if (!found?.[1] || !hosts.includes(found[0])) return null
  return { host: found[0], videoId: found[1] }
}

function stream(source: VideoSource, page: 'iframe' | 'watch'): string | null {
  const id = 'signedToken' in source ? (TOKEN.test(source.signedToken) ? source.signedToken : null) : source.videoId
  if (!id) return null
  const [customer, uid] = id.includes(':') ? id.split(':') as [string, string] : [null, id]
  return customer ? `https://customer-${customer}.cloudflarestream.com/${uid}/${page}` : `https://${page}.videodelivery.net/${uid}`
}

function vimeoAddress(videoId: string, page: 'player' | 'watch'): string | null {
  const [id, hash] = videoId.split(':') as [string, string | undefined]
  if (id === 'event') return /^\d+$/.test(hash ?? '') ? `https://vimeo.com/event/${hash}${page === 'player' ? '/embed?dnt=1' : ''}` : null
  if (!/^\d+$/.test(id)) return null
  const unlisted = hash && /^[0-9a-f]+$/.test(hash) ? hash : null
  if (page === 'watch') return `https://vimeo.com/${id}${unlisted ? `/${unlisted}` : ''}`
  return `https://player.vimeo.com/video/${id}?dnt=1${unlisted ? `&h=${unlisted}` : ''}`
}

/** The address the frame loads. It never autoplays, and YouTube plays from its no-cookie domain (VL1, VL3). */
export function playerUrl(source: VideoSource): string | null {
  if (source.host === 'stream') return stream(source, 'iframe')
  if ('signedToken' in source) return null
  if (source.host === 'youtube') return YOUTUBE_ID.test(source.videoId) ? `https://www.youtube-nocookie.com/embed/${source.videoId}` : null
  return vimeoAddress(source.videoId, 'player')
}

/** The host's own page for the video, the "Watch on" link that works without the frame (VL3). */
export function watchUrl(source: VideoSource): string | null {
  if (source.host === 'stream') return stream(source, 'watch')
  if ('signedToken' in source) return null
  if (source.host === 'youtube') return YOUTUBE_ID.test(source.videoId) ? `https://www.youtube.com/watch?v=${source.videoId}` : null
  return vimeoAddress(source.videoId, 'watch')
}

/** The frame list for a page showing players from `hosts` (VL5): only those hosts' origins. */
export function frameOrigins(hosts: readonly string[]): string[] {
  return VIDEO_HOSTS.filter(h => hosts.includes(h)).flatMap(h => PLAYER_ORIGINS[h])
}

/** The content-security header for a page with players, or null for a page without: our own frames and Turnstile's stay allowed. */
export function framePolicy(origins: readonly string[]): string | null {
  return origins.length ? ['frame-src', "'self'", 'https://challenges.cloudflare.com', ...origins].join(' ') : null
}
