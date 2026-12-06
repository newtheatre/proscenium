// Download PDF: the page at `path`, printed by Browser Run as the person asking (their session cookie
// alone goes with it), so a page they may not open prints as the page that says so.
import { setResponseHeaders } from '#kit/headers'
import { getCookie } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute, refuse, siteUrl, useContext } from '#kit'
import { SESSION_COOKIE } from '../../../identity/web'
import { pdfFileName, pdfOptions, printablePath } from '../../../print/pdf'

const input = z.object({ path: z.string().min(1).max(512), title: z.string().max(200) }) // not-policy: a path and a title

export default defineRoute({ public: true, rateLimit: 'export', input }, async (event, { input: { path, title } }) => {
  const browser = useContext().env.BROWSER
  if (!browser) refuse('core.print.pdf-unavailable', 'This site cannot make PDF files.', { status: 404, remedy: 'Print, and choose Save as PDF in the print dialog.' })
  const page = printablePath(path)
  if (!page) refuse('core.print.not-a-page', 'Only a page on this site can be printed.', { status: 422, fields: { path: 'Not a page on this site.' } })
  const value = getCookie(event, SESSION_COOKIE)
  const made = await browser.quickAction('pdf', pdfOptions({ url: await siteUrl(page), session: value ? { name: SESSION_COOKIE, value } : null }))
  if (!made.ok) refuse('core.print.pdf-failed', 'The PDF could not be made.', { status: 502, remedy: 'Try again, or print and choose Save as PDF.' })
  const name = pdfFileName(title)
  setResponseHeaders(event, {
    'content-type': 'application/pdf',
    'content-disposition': `attachment; filename="${name.replace(/"/g, '')}"; filename*=UTF-8''${encodeURIComponent(name)}`,
    'cache-control': 'private, no-store',
  })
  return new Uint8Array(await made.arrayBuffer())
})
