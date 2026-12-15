// The on-shift bar (FH-18, UI-05) in a real browser: a steward whose shift window is open sees it on
// the public site, with Tonight in the account menu; someone with no shift sees neither bar nor shift.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const stamp = `${Date.now() % 1_000_000}`
const manager = {
  kind: 'person', accountId: 'acc_onshiftlead', name: 'Morgan Rota', assurance: 'strong', reassertedAt: Date.now(),
  grants: ['core.settings.manage', 'core.modules.manage', 'core.venue.manage', 'core.production.create', 'core.performance.schedule', 'front-of-house.duty.manage', 'front-of-house.shift.manage'].map(grant),
}
const steward = { kind: 'person', accountId: `acc_onshift${stamp}`, name: 'Sam Steward', assurance: 'basic', grants: ['front-of-house.shift.sign-up', 'front-of-house.shift.view'].map(grant) }
const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })
const title = `Shift Show ${stamp}`
let performanceId = ''

test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(manager) })
  const send = async (path: string, data: unknown, method: 'post' | 'put' = 'post') => {
    const response = await api[method](path, { data, headers: { 'idempotency-key': crypto.randomUUID() } })
    expect(response.ok(), `${path}: ${await response.text()}`).toBe(true)
    return response.json()
  }
  await send('/api/core/settings', { changes: [{ key: 'core.locale.time-zone', value: 'Europe/London' }], confirm: true }, 'put')
  await send('/api/core/modules/front-of-house', { on: true }, 'put')
  const venue = await send('/api/core/venues', { name: `Shift hall ${stamp}` })
  const production = await send('/api/core/productions', { title, kind: 'own' })
  // Starts in 80 minutes and the steward is called an hour before, so the window (from half an hour
  // before the call) opened ten minutes ago.
  performanceId = (await send(`/api/core/productions/${production.id}/performances`, { venueId: venue.venueId, spaceId: venue.spaceId, startsAt: Date.now() + 80 * 60_000 })).id
  await send(`/api/core/performances/${performanceId}/schedule`, {})
  const duty = (await send('/api/front-of-house/duties', { name: `Steward ${stamp}`, callBeforeMinutes: 60, stayAfterMinutes: 30 })).dutyId
  const shift = (await send(`/api/front-of-house/performances/${performanceId}/shifts`, { dutyId: duty, places: 2 })).shiftId
  await send(`/api/front-of-house/shifts/${shift}/publish`, {})
  // Sign-up has closed this close to the call, so the manager puts the steward on.
  await send(`/api/front-of-house/shifts/${shift}/assign`, { accountId: steward.accountId, override: true })
  await api.dispose()
})

async function visit(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
}
async function noViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(results.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])
}

test.describe('on shift', () => {
  test.use(as(steward))
  test('the bar names the duty and the show and opens Tonight, and Tonight leads the account menu', async ({ page }) => {
    await visit(page, '/whats-on')
    await expect(page.getByText(`You're on shift: Steward ${stamp} for ${title}, called for`)).toBeVisible()
    await expect(page.getByRole('link', { name: 'Open Tonight' })).toHaveAttribute('href', `/live/front-of-house/${performanceId}`)
    await noViolations(page)
    await page.getByRole('button', { name: /Sam Steward/ }).first().click()
    await expect(page.getByRole('menuitem').first()).toHaveText(/Tonight/)
  })
})

test('someone with no shift sees no bar', async ({ page }) => {
  await page.setExtraHTTPHeaders({ 'x-test-actor': JSON.stringify(manager) })
  await visit(page, '/whats-on')
  await expect(page.getByRole('link', { name: 'Open Tonight' })).toHaveCount(0)
})
