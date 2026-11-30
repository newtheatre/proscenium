// VL1 (video-host-parse): each host's address forms give the right id and player address; a lookalike
// host, an address that is not https and anything else are refused.
import { describe, expect, it } from 'vitest'
import { frameSources, parseVideo, playerUrl, watchUrl } from '../../shared/video'

describe('a video address', () => {
  it('reads YouTube, Vimeo and Stream addresses', () => {
    for (const a of ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10', 'https://youtu.be/dQw4w9WgXcQ', 'https://m.youtube.com/live/dQw4w9WgXcQ', 'https://youtube.com/embed/dQw4w9WgXcQ'])
      expect(parseVideo(a)).toEqual({ host: 'youtube', videoId: 'dQw4w9WgXcQ' })
    expect(parseVideo('https://vimeo.com/76979871')).toEqual({ host: 'vimeo', videoId: '76979871' })
    expect(parseVideo('https://vimeo.com/76979871/abc123def0')).toEqual({ host: 'vimeo', videoId: '76979871/abc123def0' })
    expect(parseVideo('https://player.vimeo.com/video/76979871?h=abc123def0')).toEqual({ host: 'vimeo', videoId: '76979871/abc123def0' })
    const id = '5d5bc37ffcf54c9b82e996823bffbb81'
    expect(parseVideo(`https://customer-abc123.cloudflarestream.com/${id}/watch`)).toEqual({ host: 'stream', videoId: id })
    expect(parseVideo(`https://iframe.videodelivery.net/${id}`)).toEqual({ host: 'stream', videoId: id })
  })

  it('refuses lookalikes, plain http and other places', () => {
    for (const a of ['http://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube.com.evil.example/watch?v=dQw4w9WgXcQ', 'https://youtube.com/watch?v=short', 'https://evilvimeo.com/76979871',
      'https://cloudflarestream.com.example/5d5bc37ffcf54c9b82e996823bffbb81', 'https://user:pw@youtu.be/dQw4w9WgXcQ', 'https://example.com/video.mp4', 'not an address'])
      expect(parseVideo(a)).toBeNull()
  })

  it('builds the player from the id, without cookies or tracking, and the watch link', () => {
    expect(playerUrl({ host: 'youtube', videoId: 'dQw4w9WgXcQ' })).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')
    expect(playerUrl({ host: 'vimeo', videoId: '76979871/abc123def0' })).toBe('https://player.vimeo.com/video/76979871?dnt=1&h=abc123def0')
    expect(playerUrl({ host: 'stream', signedToken: 'a.b.c' })).toBe('https://iframe.videodelivery.net/a.b.c')
    expect(watchUrl({ host: 'youtube', videoId: 'dQw4w9WgXcQ' })).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ')
  })
})

describe('a page with players (VL5)', () => {
  it('lets in only those hosts\' players, once each, and sends nothing without one', () => {
    expect(frameSources(['stream', 'youtube', 'stream'])).toBe('frame-src \'self\' https://iframe.videodelivery.net https://www.youtube-nocookie.com')
    expect(frameSources([])).toBeNull()
  })
})
