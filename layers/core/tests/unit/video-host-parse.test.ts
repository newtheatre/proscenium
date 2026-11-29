// VL1: each host's address forms give the right id and player address; a lookalike host, a
// switched-off host and an address that is not https are refused.
import { describe, expect, it } from 'vitest'
import { frameOrigins, parseVideo, playerUrl, VIDEO_HOSTS, watchUrl } from '../../shared/video'

const ALL = VIDEO_HOSTS
const UID = '0123456789abcdef0123456789abcdef'

describe('video-host-parse', () => {
  it.each([
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://youtube.com/watch?v=dQw4w9WgXcQ&t=30s', 'dQw4w9WgXcQ'],
    ['https://m.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://youtu.be/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/live/dQw4w9WgXcQ?si=abc', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/embed/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
  ])('reads YouTube\'s %s', (address, id) => {
    const parsed = parseVideo(address, ALL)
    expect(parsed).toEqual({ host: 'youtube', videoId: id })
    expect(playerUrl(parsed!)).toBe(`https://www.youtube-nocookie.com/embed/${id}`)
    expect(watchUrl(parsed!)).toBe(`https://www.youtube.com/watch?v=${id}`)
  })

  it('reads Vimeo\'s forms and plays them with do-not-track', () => {
    expect(playerUrl(parseVideo('https://vimeo.com/76979871', ALL)!)).toBe('https://player.vimeo.com/video/76979871?dnt=1')
    const unlisted = parseVideo('https://vimeo.com/76979871/abc123', ALL)!
    expect(unlisted).toEqual({ host: 'vimeo', videoId: '76979871:abc123' })
    expect(playerUrl(unlisted)).toBe('https://player.vimeo.com/video/76979871?dnt=1&h=abc123')
    expect(watchUrl(unlisted)).toBe('https://vimeo.com/76979871/abc123')
    expect(parseVideo('https://player.vimeo.com/video/76979871?h=abc123', ALL)).toEqual(unlisted)
    const event = parseVideo('https://vimeo.com/event/12345', ALL)!
    expect(playerUrl(event)).toBe('https://vimeo.com/event/12345/embed?dnt=1')
    expect(watchUrl(event)).toBe('https://vimeo.com/event/12345')
  })

  it('reads Cloudflare Stream\'s forms', () => {
    const customer = parseVideo(`https://customer-abc123.cloudflarestream.com/${UID}/watch`, ALL)!
    expect(customer).toEqual({ host: 'stream', videoId: `abc123:${UID}` })
    expect(playerUrl(customer)).toBe(`https://customer-abc123.cloudflarestream.com/${UID}/iframe`)
    expect(watchUrl(customer)).toBe(`https://customer-abc123.cloudflarestream.com/${UID}/watch`)
    const plain = parseVideo(`https://iframe.videodelivery.net/${UID}`, ALL)!
    expect(playerUrl(plain)).toBe(`https://iframe.videodelivery.net/${UID}`)
    expect(watchUrl(plain)).toBe(`https://watch.videodelivery.net/${UID}`)
  })

  it('plays a signed Stream token without parsing or storing it, and refuses a malformed one', () => {
    expect(playerUrl({ host: 'stream', signedToken: 'aaa.bbb.ccc' })).toBe('https://iframe.videodelivery.net/aaa.bbb.ccc')
    expect(playerUrl({ host: 'stream', signedToken: '../evil' })).toBeNull()
  })

  it.each([
    'https://www.youtube.com.evil.example/watch?v=dQw4w9WgXcQ',
    'https://evilyoutube.com/watch?v=dQw4w9WgXcQ',
    'https://youtu.be.example/dQw4w9WgXcQ',
    'https://vimeo.com.example/76979871',
    'https://customer-abc.cloudflarestream.com.example/' + UID,
    'http://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://user@www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://www.youtube.com:8443/watch?v=dQw4w9WgXcQ',
    'https://www.youtube.com/watch?v=short',
    'https://www.youtube.com/channel/UC123',
    'https://vimeo.com/channels/staffpicks',
    'javascript:alert(1)',
    'not an address',
  ])('refuses %s', (address) => {
    expect(parseVideo(address, ALL)).toBeNull()
  })

  it('refuses a host that is switched off', () => {
    expect(parseVideo('https://vimeo.com/76979871', ['youtube'])).toBeNull()
    expect(parseVideo(`https://iframe.videodelivery.net/${UID}`, ['youtube', 'vimeo'])).toBeNull()
  })

  it('lists only the switched-on hosts\' player origins', () => {
    expect(frameOrigins(['youtube'])).toEqual(['https://www.youtube-nocookie.com'])
    expect(frameOrigins([])).toEqual([])
    expect(frameOrigins(['vimeo', 'nonsense'])).toEqual(['https://player.vimeo.com', 'https://vimeo.com'])
  })
})
