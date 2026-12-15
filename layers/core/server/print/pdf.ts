// A printed page as a PDF file (Download PDF beside Print): Browser Run opens the page the person is
// looking at, as them, and prints it, so the file is the same branded sheet as the paper.
import { safeNext } from '../../shared/next'

export { pdfFileName } from '../../shared/print-file'

/** A page on this site to print, or null: never an API address, another site, or a fragment. */
export function printablePath(raw: unknown): string | null {
  const path = safeNext(raw)?.replace(/#.*$/, '')
  if (!path || path === '/api' || path.startsWith('/api/') || path.startsWith('/api?')) return null
  return path
}

export interface PdfRequest { url: string, session: { name: string, value: string } | null }

const WAIT = { page: 30_000, sheet: 15_000 } // not-policy: how long Browser Run may take to load and draw the page

/** What Browser Run is asked to do: open the page with the person's session alone, wait for the sheet, print it. */
export function pdfOptions(request: PdfRequest): BrowserRunPDFOptions {
  const origin = new URL(request.url).origin
  return {
    url: request.url,
    ...(request.session ? { cookies: [{ ...request.session, url: origin, path: '/', secure: true, httpOnly: true, sameSite: 'Lax' as const }] } : {}),
    emulateMediaType: 'print',
    gotoOptions: { waitUntil: 'networkidle0', timeout: WAIT.page },
    waitForSelector: { selector: '.print-sheet', timeout: WAIT.sheet },
    pdfOptions: { preferCSSPageSize: true, printBackground: true },
  }
}
