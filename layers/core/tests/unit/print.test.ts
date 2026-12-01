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
