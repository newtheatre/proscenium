// Download PDF: the site makes a PDF only with Browser Run, of a page on this site, as the person
// asking (their session cookie and nothing else), and says so when it cannot.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import available from '../../server/api/core/print/index.get'
import makePdf from '../../server/api/core/print/pdf.post'
import { resetRateLimits } from '#kit/ratelimit'
import { env, server } from '../../../../tests/integration/helpers'

const handle = server({ 'GET /api/core/print': available, 'POST /api/core/print/pdf': makePdf })
const asked: { action: string, options: BrowserRunPDFOptions }[] = []
const fakeBrowser = (ok = true) => ({
  quickAction: async (action: string, options: BrowserRunPDFOptions) => {
    asked.push({ action, options })
    return ok ? new Response(new TextEncoder().encode('%PDF-1.7 test'), { headers: { 'content-type': 'application/pdf' } }) : new Response('{}', { status: 500 })
  },
})

function post(body: object, cookie?: string) {
  return handle(new Request('http://test/api/core/print/pdf', { method: 'POST', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) }))
}

beforeEach(() => {
  asked.length = 0
  resetRateLimits()
})
afterEach(() => {
  delete env.BROWSER
})

describe('Download PDF', () => {
  it('is offered only where the site has Browser Run', async () => {
    expect(await (await handle(new Request('http://test/api/core/print'))).json()).toEqual({ pdf: false })
    env.BROWSER = fakeBrowser() as unknown as BrowserRun
    expect(await (await handle(new Request('http://test/api/core/print'))).json()).toEqual({ pdf: true })
  })

  it('refuses without Browser Run, pointing at Save as PDF', async () => {
    const response = await post({ path: '/bar/allergens', title: 'Allergens' })
    expect(response.status).toBe(404)
    expect(await response.json()).toMatchObject({ code: 'core.print.pdf-unavailable' })
  })

  it('prints the page as the person, with their session cookie alone, and names the file', async () => {
    env.BROWSER = fakeBrowser() as unknown as BrowserRun
    const response = await post({ path: '/console/reports/box-office.sales?scope=production:1', title: 'Sales - Nottingham New Theatre' }, '__Host-proscenium-session=abc123; theme=dark')
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('application/pdf')
    expect(response.headers.get('content-disposition')).toContain('filename="Sales - Nottingham New Theatre.pdf"')
    expect(new TextDecoder().decode(await response.arrayBuffer())).toBe('%PDF-1.7 test')
    expect(asked).toHaveLength(1)
    expect(asked[0]!.action).toBe('pdf')
    expect(asked[0]!.options).toMatchObject({ url: 'http://test/console/reports/box-office.sales?scope=production:1' })
    expect(asked[0]!.options.cookies).toEqual([expect.objectContaining({ name: '__Host-proscenium-session', value: 'abc123' })])
  })

  it('prints a public page for someone signed out, with no cookie', async () => {
    env.BROWSER = fakeBrowser() as unknown as BrowserRun
    expect((await post({ path: '/bar/allergens', title: 'Allergens' })).status).toBe(200)
    expect(asked[0]!.options.cookies).toBeUndefined()
  })

  it('refuses anything but a page on this site, without asking Browser Run', async () => {
    env.BROWSER = fakeBrowser() as unknown as BrowserRun
    for (const path of ['/api/core/me', '//evil.example/x', 'https://evil.example/']) {
      const response = await post({ path, title: 'x' })
      expect(response.status).toBe(422)
      expect(await response.json()).toMatchObject({ code: 'core.print.not-a-page' })
    }
    expect(asked).toHaveLength(0)
  })

  it('says so when Browser Run fails', async () => {
    env.BROWSER = fakeBrowser(false) as unknown as BrowserRun
    const response = await post({ path: '/bar/allergens', title: 'Allergens' })
    expect(response.status).toBe(502)
    expect(await response.json()).toMatchObject({ code: 'core.print.pdf-failed' })
  })
})
