// The printed page's foot (PrintSheet), written as @page margin boxes because a margin box cannot read
// the document. Text goes in as quoted CSS strings; the page numbers become the browser's counters.

/** Text as a CSS string, so a theatre's name cannot end the rule it sits in. */
export function cssString(text: string): string {
  return `"${text.replace(/[\\"]/g, c => `\\${c}`).replace(/[\n\r\f]/g, ' ')}"`
}

/** "Page {page} of {pages}", in the theatre's words, as margin box content. */
export function pageNumbers(template: string): string {
  return template.split(/(\{pages?\})/).filter(Boolean)
    .map(part => part === '{page}' ? 'counter(page)' : part === '{pages}' ? 'counter(pages)' : cssString(part))
    .join(' ')
}

const BOX = 'font-family:system-ui,sans-serif;font-size:8pt;color:#525252' // not-policy: the foot's type

/** The rule that draws the foot of every printed page: the theatre and time, then the page numbers. */
export function printPageCss(foot: { footer: string, pages: string }): string {
  return `@page{@bottom-left{content:${cssString(foot.footer)};${BOX}}@bottom-right{content:${pageNumbers(foot.pages)};${BOX}}}`
}
