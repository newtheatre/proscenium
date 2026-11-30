// video.token and video.states (09-test-plan): what Training works out from Stream without asking it.
import { describe, expect, it } from 'vitest'
import { signPlaybackToken, videoState } from '../../server/video-playback'

const NOW = Date.UTC(2026, 10, 30, 12)

describe('video.states (VD2)', () => {
  it('maps each Stream answer to a state', () => {
    expect(videoState({ uid: 'a', status: { state: 'pendingupload' }, uploadExpiry: new Date(NOW + 60_000).toISOString() }, NOW).status).toBe('uploading')
    for (const state of ['downloading', 'queued', 'inprogress']) expect(videoState({ uid: 'a', status: { state } }, NOW).status).toBe('processing')
    expect(videoState({ uid: 'a', status: { state: 'ready' }, readyToStream: false }, NOW).status).toBe('processing')
    expect(videoState({ uid: 'a', status: { state: 'ready' }, readyToStream: true, duration: 61.6 }, NOW)).toEqual({ status: 'ready', reason: null, durationSeconds: 62 })
    expect(videoState({ uid: 'a', status: { state: 'error', errorReasonCode: 'ERR_DURATION_EXCEED_CONSTRAINT', errorReasonText: 'The video is longer than allowed.' } }, NOW))
      .toEqual({ status: 'failed', reason: 'The video is longer than allowed.', durationSeconds: null })
  })

  it('fails an upload address unused past its expiry, and a video Stream does not have', () => {
    expect(videoState({ uid: 'a', status: { state: 'pendingupload' }, uploadExpiry: new Date(NOW - 1).toISOString() }, NOW)).toEqual({ status: 'failed', reason: 'expired', durationSeconds: null })
    expect(videoState(null, NOW)).toEqual({ status: 'failed', reason: 'not-found', durationSeconds: null })
  })

  it('keeps a reason within the column', () => {
    expect(videoState({ uid: 'a', status: { state: 'error', errorReasonText: 'x'.repeat(500) } }, NOW).reason).toHaveLength(200)
  })
})

const decode = (part: string) => JSON.parse(atob(part.replaceAll('-', '+').replaceAll('_', '/')))

describe('video.token (VD4)', () => {
  it('names the one video, expires at the end of playback-for, carries the key id and verifies with the public half', async () => {
    const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'])
    const jwk = btoa(JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey)))
    const expiresAt = NOW + 2 * 3_600_000
    const token = await signPlaybackToken({ id: 'key-1', jwk }, 'f1e2d3c4b5a6f1e2d3c4b5a6f1e2d3c4', expiresAt)
    const [header, payload, signature] = token.split('.')
    expect(decode(header!)).toEqual({ alg: 'RS256', kid: 'key-1' })
    expect(decode(payload!)).toEqual({ sub: 'f1e2d3c4b5a6f1e2d3c4b5a6f1e2d3c4', kid: 'key-1', exp: expiresAt / 1000 })
    const bytes = Uint8Array.from(atob(signature!.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0))
    expect(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', pair.publicKey, bytes, new TextEncoder().encode(`${header}.${payload}`))).toBe(true)
  })
})
