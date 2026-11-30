// Cloudflare Stream, for uploaded lesson videos (part 5, VD1 to VD9). Training calls it for five
// things only: a direct upload address, a video's state, the signing key, deleting a video and the
// minutes stored. The token is never shown, logged or returned: errors carry Cloudflare's numeric
// codes only. Tests swap the transport with setStreamFetch().
//
// Endpoints, from Cloudflare's API reference (Stream):
//   POST   /accounts/{account}/stream/direct_upload    a one-time upload address and the video's uid
//   GET    /accounts/{account}/stream/{uid}            one video, with its state
//   POST   /accounts/{account}/stream/keys             a signing key for playback tokens
//   DELETE /accounts/{account}/stream/{uid}            delete a video
//   GET    /accounts/{account}/stream/storage-usage    minutes stored
import { credential, useSetting } from '#kit'
import { streamFetch, type StreamFetch } from './calls/stream/transport'

const API = 'https://api.cloudflare.com/client/v4'

let transport: StreamFetch = streamFetch

/** Replaces the transport, for tests. Passing nothing restores fetch. */
export function setStreamFetch(next?: StreamFetch): void {
  transport = next ?? streamFetch
}

/** A refused or failed call, carrying Cloudflare's error codes and the HTTP status only. */
export class StreamError extends Error {
  constructor(readonly status: number, readonly codes: number[]) {
    super(`training.stream.failed: ${status} ${codes.join(',')}`)
    this.name = 'StreamError'
  }
}

export interface StreamAccess { account: string, token: string }

/** The account and token when both are set (VD1); null turns uploads and playback off (VD5). */
export async function streamAccess(): Promise<StreamAccess | null> {
  const account = await useSetting('training.videos.stream-account') as string | null
  if (!account) return null
  const token = await credential('TRAINING_STREAM_TOKEN')
  return token ? { account, token } : null
}

async function api<T>(access: StreamAccess, path: string, init: { method?: string, body?: unknown } = {}): Promise<T> {
  const response = await transport(`${API}/accounts/${encodeURIComponent(access.account)}/stream${path}`, {
    method: init.method ?? 'GET',
    headers: { 'authorization': `Bearer ${access.token}`, 'content-type': 'application/json' },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  })
  const json = await response.json().catch(() => null) as { success?: boolean, errors?: { code: number }[], result?: T } | null
  if (!response.ok || !json?.success) throw new StreamError(response.status, (json?.errors ?? []).map(e => e.code))
  return json.result as T
}

/** A one-time address the browser sends the file to, signed playback only (VD1). */
export async function directUpload(access: StreamAccess, options: { maxDurationSeconds: number, expiresAt: number }): Promise<{ uid: string, uploadURL: string }> {
  return api(access, '/direct_upload', { method: 'POST', body: { maxDurationSeconds: options.maxDurationSeconds, requireSignedURLs: true, expiry: new Date(options.expiresAt).toISOString() } })
}

/** What Stream says of one video; the fields Training reads (VD2). */
export interface StreamVideo {
  uid: string
  readyToStream?: boolean
  status?: { state?: string, errorReasonCode?: string, errorReasonText?: string }
  duration?: number
  uploadExpiry?: string | null
}

/** One video, or null when Stream has no such video. */
export async function streamVideo(access: StreamAccess, uid: string): Promise<StreamVideo | null> {
  try {
    return await api<StreamVideo>(access, `/${encodeURIComponent(uid)}`)
  }
  catch (e) {
    if (e instanceof StreamError && e.status === 404) return null // not-policy: HTTP status
    throw e
  }
}

/** A new signing key: its id and the private half as a base64 JWK (VD4). */
export async function createSigningKey(access: StreamAccess): Promise<{ id: string, jwk: string }> {
  return api(access, '/keys', { method: 'POST' })
}

/** Deletes a video; one Stream no longer has counts as deleted. */
export async function deleteStreamVideo(access: StreamAccess, uid: string): Promise<void> {
  try {
    await api<unknown>(access, `/${encodeURIComponent(uid)}`, { method: 'DELETE' })
  }
  catch (e) {
    if (!(e instanceof StreamError && e.status === 404)) throw e // not-policy: HTTP status
  }
}

/** The minutes the account stores, for Training's settings page (VD9). */
export async function storageMinutes(access: StreamAccess): Promise<{ minutes: number, videos: number }> {
  const usage = await api<{ totalStorageMinutes?: number, videoCount?: number }>(access, '/storage-usage')
  return { minutes: usage.totalStorageMinutes ?? 0, videos: usage.videoCount ?? 0 }
}
