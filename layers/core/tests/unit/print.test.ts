// Printing (PrintSheet): the page's foot is CSS the browser draws in the margin, so the theatre's name
// is quoted safely and the page numbers become the browser's own counters.
import { describe, expect, it } from 'vitest'
import { cssString, pageNumbers, printPageCss } from '../../app/utils/print'

describe('the printed page\'s foot', () => {
  it('quotes text so a name cannot end the rule', () => {
    expect(cssString('New "Theatre" \\ Co')).toBe('"New \\"Theatre\\" \\\\ Co"')
    expect(cssString('one\ntwo')).toBe('"one two"')
    expect(cssString('a } @page { b')).toBe('"a } @page { b"')
  })

  it('turns "Page {page} of {pages}" into the browser\'s counters, in the theatre\'s words', () => {
    expect(pageNumbers('Page {page} of {pages}')).toBe('"Page " counter(page) " of " counter(pages)')
    expect(pageNumbers('{page}/{pages}')).toBe('counter(page) "/" counter(pages)')
  })

  it('puts the theatre and the time on the left and the page numbers on the right', () => {
    const css = printPageCss({ footer: 'Nottingham New Theatre · Printed 1 Dec', pages: 'Page {page} of {pages}' })
    expect(css).toMatch(/^@page\{@bottom-left\{content:"Nottingham New Theatre · Printed 1 Dec";/)
    expect(css).toContain('@bottom-right{content:"Page " counter(page) " of " counter(pages);')
  })
})

describe('Download PDF', async () => {
  const { pdfFileName, pdfOptions, printablePath } = await import('../../server/print/pdf')

  it('prints a page on this site only, never the API, another site or a fragment', () => {
    expect(printablePath('/console/reports/x?scope=production:1#top')).toBe('/console/reports/x?scope=production:1')
    expect(printablePath('/api/core/me')).toBeNull()
    expect(printablePath('/api')).toBeNull()
    expect(printablePath('//evil.example/page')).toBeNull()
    expect(printablePath('https://evil.example/')).toBeNull()
    expect(printablePath('/%2F%2Fevil.example')).toBeNull()
  })

  it('names the file from the title in characters any system accepts', () => {
    expect(pdfFileName('Call sheet 3 - Café: "Hamlet"/Act 1 - NNT')).toBe('Call sheet 3 - Cafe Hamlet Act 1 - NNT.pdf')
    expect(pdfFileName('///')).toBe('Printout.pdf')
  })

  it('sends the person\'s session alone, waits for the sheet and keeps the page\'s own size', () => {
    const options = pdfOptions({ url: 'https://theatre.example/bar/allergens', session: { name: '__Host-proscenium-session', value: 's3cret' } })
    expect(options).toMatchObject({
      url: 'https://theatre.example/bar/allergens',
      cookies: [{ name: '__Host-proscenium-session', value: 's3cret', url: 'https://theatre.example', path: '/', secure: true, httpOnly: true }],
      emulateMediaType: 'print',
      waitForSelector: { selector: '.print-sheet' },
      pdfOptions: { preferCSSPageSize: true, printBackground: true },
    })
    expect(pdfOptions({ url: 'https://theatre.example/bar/allergens', session: null })).not.toHaveProperty('cookies')
  })
})
