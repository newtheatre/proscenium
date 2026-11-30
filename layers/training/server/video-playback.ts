// What Training works out from Stream without asking it: a video's state from Stream's answer (VD2)
// and a viewer's playback token, signed here with the account's signing key (VD4). No kit imports,
// so the unit tests run these as they are.
import type { VideoState } from '../shared/states'
import type { StreamVideo } from './stream'

const REASON_LENGTH = 200 // not-policy: the schema's limit on failed_reason (part 2)
const SECOND = 1000 // not-policy: a JWT's times are whole seconds

export interface ReadState { status: Exclude<VideoState, 'deleted'>, reason: string | null, durationSeconds: number | null }

const failed = (reason: string): ReadState => ({ status: 'failed', reason: reason.slice(0, REASON_LENGTH), durationSeconds: null })
const durationOf = (video: StreamVideo) => typeof video.duration === 'number' && video.duration > 0 ? Math.round(video.duration) : null

/** An upload address unused past its expiry is a failure (VD2). */
function waiting(video: StreamVideo, now: number): ReadState {
  const expiry = video.uploadExpiry ? Date.parse(video.uploadExpiry) : Number.NaN
  return Number.isFinite(expiry) && expiry <= now ? failed('expired') : { status: 'uploading', reason: null, durationSeconds: null }
}

/** The state Stream's answer means at `now`; no video at all is a failure. */
export function videoState(video: StreamVideo | null, now: number): ReadState {
  if (!video) return failed('not-found')
  const state = video.status?.state ?? 'pendingupload'
  if (state === 'ready' && video.readyToStream) return { status: 'ready', reason: null, durationSeconds: durationOf(video) }
  if (state === 'error') return failed(video.status?.errorReasonText || video.status?.errorReasonCode || 'error')
  if (state === 'pendingupload') return waiting(video, now)
  // downloading, queued, inprogress, or ready but not yet streamable.
  return { status: 'processing', reason: null, durationSeconds: durationOf(video) }
}

/** The account's signing key as Training holds it: Stream's key id and the private half as a base64 JWK. */
export interface SigningKey { account: string, id: string, jwk: string }

const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
const text = (value: unknown) => base64url(new TextEncoder().encode(JSON.stringify(value)))

/** A token that plays the one video `uid` until `expiresAt`, signed RS256 with the key's id (VD4). */
export async function signPlaybackToken(key: Pick<SigningKey, 'id' | 'jwk'>, uid: string, expiresAt: number): Promise<string> {
  const jwk = JSON.parse(atob(key.jwk)) as JsonWebKey
  const signer = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
  const body = `${text({ alg: 'RS256', kid: key.id })}.${text({ sub: uid, kid: key.id, exp: Math.floor(expiresAt / SECOND) })}`
  const signature = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', signer, new TextEncoder().encode(body)))
  return `${body}.${base64url(signature)}`
}
