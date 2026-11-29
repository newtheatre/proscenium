// A performance's livestream on its public page (C-64): nothing is asked of the host until Play is
// pressed (VL4), the frame is sandboxed, titled and never autoplays (VL3), Remember skips the notice
// in that browser only, and the notice is reached and pressed by keyboard with a Watch on link beneath.
import { test, expect, type Page, type BrowserContext } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const person = (accountId: string, name: string, abilities: string[]) => ({ kind: 'person', accountId, name, assurance: 'strong', reassertedAt: Date.now(), grants: abilities.map(grant) })
const owner = person('acc_videoowner', 'Video Owner', ['core.settings.manage', 'core.modules.manage', 'core.vocabulary.manage'])
const manager = person('acc_videomanager', 'Video Manager', ['core.production.view', 'core.production.create', 'core.production.edit', 'core.production.publish', 'core.performance.schedule', 'core.venue.manage'])
const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })
const stamp = Date.now() % 1_000_000
const title = `The Streamed Show ${stamp}`
const MINUTE = 60_000
let slug = ''

test.beforeAll(async ({ playwright }) => {
  const base = { baseURL: 'http://localhost:8788' }
  const settings = await playwright.request.newContext({ ...base, ...as(owner) })
  const set = await settings.put('/api/core/settings', { data: { changes: [{ key: 'core.locale.time-zone', value: 'Europe/London' }, { key: 'core.rate-limits.write', value: { count: 10000, per: '1m' } }], confirm: true } })
  expect(set.ok(), await set.text()).toBe(true)
  expect((await settings.put('/api/core/modules/public-site', { data: { on: true } })).ok()).toBe(true)
  const play = ((await (await settings.get('/api/core/vocabularies/core.production-category')).json()).terms as { id: string, slug: string }[]).find(t => t.slug === 'play')!

  const api = await playwright.request.newContext({ ...base, ...as(manager) })
  const send = async (path: string, data: unknown, method: 'post' | 'patch' = 'post') => {
    const response = await api[method](path, { data, headers: { 'idempotency-key': crypto.randomUUID() } })
    expect(response.ok(), `${path}: ${await response.text()}`).toBe(true)
    return response.json()
  }
  const production = await send('/api/core/productions', { title, kind: 'own' })
  await send(`/api/core/productions/${production.id}`, { summary: 'A play, streamed.', categoryTermId: play.id, effectsConfirmedNone: true, advisoriesConfirmedNone: true, externalBookingUrl: 'https://tickets.example/streamed' }, 'patch')
  const venue = await send('/api/core/venues', { name: `Streaming Theatre ${stamp}` })
  // Doors opened twenty minutes ago and it starts in ten, so the livestream is showing now (VL2).
  const performance = await send(`/api/core/productions/${production.id}/performances`, {
    venueId: venue.venueId, spaceId: venue.spaceId, startsAt: Date.now() + 10 * MINUTE, doorsBeforeMinutes: 30, runningMinutes: 120,
    videoUrl: 'https://www.youtube.com/live/dQw4w9WgXcQ', videoKind: 'live',
  })
  await send(`/api/core/performances/${performance.id}/schedule`, {})
  await send(`/api/core/productions/${production.id}/publish`, {})
  slug = (await (await api.get(`/api/core/productions/${production.id}`)).json()).production.slug
  await api.dispose()
  await settings.dispose()
})

/** Counts every request to the video hosts, answering them so nothing leaves the test. */
async function watchHosts(context: BrowserContext): Promise<{ count: () => number }> {
  let hits = 0
  await context.route(/^https:\/\/([\w-]+\.)*(youtube|youtube-nocookie|ytimg|googlevideo)\.com\//, async (route) => {
    hits++
    await route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>player</title>' })
  })
  return { count: () => hits }
}
async function visit(page: Page) {
  await page.goto(`/whats-on/${slug}`)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
}
const playButton = (page: Page) => page.getByRole('button', { name: new RegExp(`^Play Video: ${title}`) })

test('video-no-request-before-play: loading asks nothing of the host; Play loads the frame; Remember is this browser\'s only', async ({ page, context, browser }) => {
  const hosts = await watchHosts(context)
  await visit(page)
  await expect(page.getByRole('heading', { name: 'Watch', level: 2 })).toBeVisible()
  await expect(playButton(page)).toBeVisible()
  await expect(page.getByText('The video plays from YouTube, which may set cookies once you press Play.')).toBeVisible()
  await expect(page.locator('iframe')).toHaveCount(0)
  expect(hosts.count()).toBe(0)

  await page.getByRole('checkbox', { name: 'Remember for YouTube in this browser' }).check()
  await playButton(page).click()
  const frame = page.locator('iframe')
  await expect(frame).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')
  await expect(frame).toHaveAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation allow-popups')
  await expect(frame).toHaveAttribute('referrerpolicy', 'strict-origin')
  await expect(frame).toHaveAttribute('title', new RegExp(`^Video: ${title}, `))
  await expect.poll(() => hosts.count()).toBeGreaterThan(0)

  // Remembered: the frame loads without the notice next time, in this browser alone.
  await visit(page)
  await expect(page.locator('iframe')).toHaveCount(1)
  const other = await browser.newContext({ baseURL: 'http://localhost:8788' })
  const otherHosts = await watchHosts(other)
  const fresh = await other.newPage()
  await visit(fresh)
  await expect(playButton(fresh)).toBeVisible()
  await expect(fresh.locator('iframe')).toHaveCount(0)
  expect(otherHosts.count()).toBe(0)
  await other.close()
})

test('video-player-a11y: the notice is reached and pressed by keyboard, never autoplays, with Watch on beneath', async ({ page, context }) => {
  await watchHosts(context)
  await visit(page)
  const watchOn = page.getByRole('link', { name: 'Watch on YouTube' })
  await expect(watchOn).toHaveAttribute('href', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ')
  const results = await new AxeBuilder({ page }).include('section[aria-labelledby="videos-heading"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(results.violations.map(v => v.id)).toEqual([])
  await playButton(page).focus()
  await expect(playButton(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('iframe')).toHaveAttribute('src', /^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ$/)
  await expect(page.locator('iframe')).not.toHaveAttribute('src', /autoplay/)
  await expect(watchOn).toBeVisible()
})
