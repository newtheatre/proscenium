// The show report on the night with no signal (S20, PD-30; productions test plan, show reports): three
// timings and a note made offline wait on the device, then go once and in order when it reconnects.
import { test, expect, type Page } from '@playwright/test'

const grant = (ability: string) => ({ ability, via: 'test' })
const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })
const owner = { kind: 'person', accountId: 'acc_reportowner', name: 'Report Owner', assurance: 'strong', reassertedAt: Date.now(), grants: ['core.modules.manage', 'core.settings.manage', 'core.production.view', 'core.production.create', 'core.performance.schedule', 'core.venue.manage'].map(grant) }
const stageManager = { kind: 'person', accountId: 'acc_reportsm', name: 'Sam Stage', assurance: 'strong', reassertedAt: Date.now(), grants: ['productions.report.view', 'productions.report.write', 'productions.report.submit'].map(grant) }
const HOUR = 3_600_000

let performanceId = ''
test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(owner) })
  const write = async (method: 'post' | 'put', url: string, data: object) => {
    const response = await api[method](url, { data })
    expect(response.ok(), await response.text()).toBe(true)
    return response.json()
  }
  const RUN = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  await write('put', '/api/core/settings', { changes: [{ key: 'core.rate-limits.default', value: 10000 }] })
  await write('put', '/api/core/modules/productions', { on: true })
  const production = await write('post', '/api/core/productions', { title: `The Wings ${RUN}`, kind: 'own' })
  const venue = await write('post', '/api/core/venues', { name: `Wings Hall ${RUN}` })
  const startsAt = Date.now() + HOUR
  performanceId = (await write('post', `/api/core/productions/${production.id}/performances`, { venueId: venue.venueId, spaceId: venue.spaceId, startsAt, endsAt: startsAt + 2 * HOUR })).id
  await api.dispose()
})
test.use(as(stageManager))

async function visit(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
}

test('taps and a note made offline are all written once, in order, on reconnecting', async ({ page, context, request }) => {
  await visit(page, `/live/show-report/${performanceId}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Show report' })).toBeVisible()

  await context.setOffline(true)
  await expect(page.getByRole('status').filter({ hasText: 'Offline' })).toBeVisible()
  // Each tap is read back from the device, so the next moment is offered without the server.
  for (const moment of ['Act 1 up', 'Act 1 down', 'Act 2 up']) await page.getByRole('button', { name: moment }).click()
  await expect(page.getByRole('button', { name: 'Act 2 down' })).toBeVisible()
  await page.getByRole('textbox', { name: 'Note', exact: true }).fill('Prop table light out in the interval')
  await page.getByRole('button', { name: 'Add a note' }).click()
  await expect(page.getByText('Waiting to send', { exact: true })).toHaveCount(4)

  await context.setOffline(false)
  await expect(page.getByText('Waiting to send', { exact: true })).toHaveCount(0, { timeout: 15_000 })
  await expect(page.getByText('Prop table light out in the interval')).toBeVisible()

  const report = await (await request.get(`/api/productions/performances/${performanceId}/show-report`)).json()
  expect(report.timings.map((x: { kind: string, act: number | null }) => `${x.kind} ${x.act}`)).toEqual(['act-up 1', 'act-down 1', 'act-up 2'])
  expect(report.notes.map((n: { body: string }) => n.body)).toEqual(['Prop table light out in the interval'])
  // A reload sends nothing again: the queue was emptied, not kept to go twice.
  await visit(page, `/live/show-report/${performanceId}`)
  await expect(page.getByRole('button', { name: 'Act 2 down' })).toBeVisible()
  const again = await (await request.get(`/api/productions/performances/${performanceId}/show-report`)).json()
  expect([again.timings.length, again.notes.length]).toEqual([3, 1])
})
