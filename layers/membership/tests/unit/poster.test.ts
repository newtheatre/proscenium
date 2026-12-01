// The QR poster for a scheme's join page: the words on it are escaped, the link is written out, and
// a long summary is cut to three lines.
import { describe, expect, it } from 'vitest'
import { membershipPosterSvg } from '../../app/utils/membership-poster'

describe('the join poster', () => {
  const text = { theatre: 'New Theatre & Co', title: 'Join NNT <Members>', summary: null, url: 'https://example.org/join/nnt-members', scan: 'Scan to join' }

  it('writes the theatre, the scheme and the link, escaped', () => {
    const svg = membershipPosterSvg(text)
    expect(svg).toContain('New Theatre &amp; Co')
    expect(svg).toContain('&lt;Members&gt;')
    expect(svg).toContain('https://example.org/join/nnt-members')
    expect(svg).toContain('Scan to join')
    expect(svg).toMatch(/<path d="M\d/)
  })

  it('keeps a long summary to three lines', () => {
    const svg = membershipPosterSvg({ ...text, summary: 'word '.repeat(200) })
    const lines = svg.match(/font-size="72"/g) ?? []
    expect(lines).toHaveLength(3)
    expect(svg).toContain('…')
  })

  it('heads the poster with the logo instead of the name, and bands it in the brand\'s colour', () => {
    const svg = membershipPosterSvg({ ...text, logo: { data: 'data:image/png;base64,AAAA', width: 400, height: 100 }, ink: '#7f1d1d' })
    expect(svg).toContain('<image href="data:image/png;base64,AAAA" x="720" y="140" width="1040" height="260"')
    expect(svg).not.toContain('New Theatre &amp; Co')
    expect(svg.match(/fill="#7f1d1d"/g)).toHaveLength(3)
  })

  it('ignores an ink that is not a colour', () => {
    const svg = membershipPosterSvg({ ...text, ink: 'red" onload="x' })
    expect(svg).not.toContain('onload')
    expect(svg).toContain('New Theatre &amp; Co')
  })
})
