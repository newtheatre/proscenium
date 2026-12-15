// A performance and a season have record pages of their own (UI-12): a performance's date, place and
// line-up, a season's productions, reached from the production's page. The performance is the night's
// hub (UI-48): its tickets, door list, rota and reports are tabs on it.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })
const manager = { kind: 'person', accountId: 'acc_recordpages', name: 'Rae Records', assurance: 'strong', reassertedAt: Date.now(), grants: ['core.production.view', 'core.production.create', 'core.production.edit', 'core.performance.schedule', 'core.venue.manage', 'core.season.manage'].map(grant) }
const RUN = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
let productionId = ''
let performanceId = ''
let seasonId = ''
let venueId = ''

test.beforeAll(async ({ playwright }) => {
  const owner = { kind: 'person', accountId: 'acc_recordpagesowner', name: 'Record Owner', assurance: 'strong', reassertedAt: Date.now(), grants: [grant('core.settings.manage'), grant('core.modules.manage')] }
  const settings = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(owner) })
  expect((await settings.put('/api/core/settings', { data: { changes: [{ key: 'core.locale.time-zone', value: 'Europe/London' }], confirm: true } })).ok()).toBe(true)
  for (const id of ['finance', 'payments', 'box-office', 'front-of-house', 'productions']) {
    const on = await settings.put(`/api/core/modules/${id}`, { data: { on: true }, headers: { 'idempotency-key': crypto.randomUUID() } })
    expect(on.ok(), await on.text()).toBe(true)
  }
  await settings.dispose()
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(manager) })
  seasonId = (await (await api.post('/api/core/seasons', { data: { name: `Paged Season ${RUN}`, startsOn: '2032-03-01', endsOn: '2032-03-31' } })).json()).id
  productionId = (await (await api.post('/api/core/productions', { data: { title: `Paged Play ${RUN}`, kind: 'own', seasonId } })).json()).id
  const venue = await (await api.post('/api/core/venues', { data: { name: `Paged Hall ${RUN}` } })).json()
  venueId = venue.venueId
  const added = await api.post(`/api/core/productions/${productionId}/performances`, { data: { venueId: venue.venueId, spaceId: venue.spaceId, startsAt: Date.parse('2032-03-12T19:30:00Z'), endsAt: Date.parse('2032-03-12T21:30:00Z') } })
  expect(added.ok(), await added.text()).toBe(true)
  performanceId = ((await added.json()) as { id: string }).id
  await api.dispose()
})
test.use(as(manager))

async function visit(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
}
async function noViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(results.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])
}

test('a performance opens from its production\'s Dates tab as a page of its own, with its line-up', async ({ page }) => {
  await visit(page, `/console/programme/productions/${productionId}?tab=dates`)
  await page.getByRole('button', { name: /^Actions for / }).first().click()
  await page.getByRole('menuitem', { name: 'Open' }).click()
  await expect(page).toHaveURL(new RegExp(`/console/programme/performances/${performanceId}`))
  await expect(page.getByRole('heading', { level: 1 })).toContainText(`Paged Play ${RUN}`)
  await expect(page.getByText(`Paged Hall ${RUN}`).first()).toBeVisible()
  await expect(page.getByRole('link', { name: 'Change on Dates' })).toHaveAttribute('href', `/console/programme/productions/${productionId}?tab=dates`)
  await noViolations(page)
  await page.getByRole('tab', { name: 'Line-up and credits' }).click()
  await expect(page).toHaveURL(/tab=line-up/)
  await noViolations(page)
})

test('a performance is the night\'s hub: its tickets, door list, rota and both reports are tabs on it (UI-48)', async ({ browser }) => {
  const lead = { kind: 'person', accountId: 'acc_recordpageslead', name: 'Nia Night', assurance: 'strong', reassertedAt: Date.now(), grants: ['core.production.view', 'box-office.performance.manage', 'box-office.ticket.admit', 'front-of-house.shift.view', 'front-of-house.night-report.view', 'productions.report.view'].map(grant) }
  const context = await browser.newContext(as(lead))
  const page = await context.newPage()
  await visit(page, `/console/programme/performances/${performanceId}`)
  const tabs = page.getByRole('tablist')
  await expect(tabs.getByRole('tab')).toHaveText(['Overview', 'Line-up and credits', 'Reports', 'Tickets', 'Door list', 'Rota'])
  await tabs.getByRole('tab', { name: 'Tickets' }).click()
  await expect(page.getByRole('link', { name: 'Open the night\'s set-up' })).toHaveAttribute('href', `/console/box-office/performances/${performanceId}`)
  await noViolations(page)
  await tabs.getByRole('tab', { name: 'Door list' }).click()
  await expect(page.getByRole('link', { name: 'Open the door list' })).toHaveAttribute('href', `/console/box-office/performances/${performanceId}/door`)
  // No shifts yet, so the rota tab says so and leads to the night's rota to set it up.
  await tabs.getByRole('tab', { name: 'Rota' }).click()
  await expect(page.getByRole('link', { name: 'Set up the rota' })).toHaveAttribute('href', `/console/front-of-house/rota/${performanceId}`)
  await noViolations(page)
  await tabs.getByRole('tab', { name: 'Reports' }).click()
  await expect(page).toHaveURL(/tab=reports/)
  await expect(page.getByRole('heading', { name: 'Show report', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Night report', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Open the night report' })).toHaveAttribute('href', `/console/front-of-house/night-reports/${performanceId}`)
  await noViolations(page)
  // An old link to the show report's tab opens the tab that now holds it.
  await visit(page, `/console/programme/performances/${performanceId}?tab=productions.show-report`)
  await expect(tabs.getByRole('tab', { name: 'Reports' })).toHaveAttribute('aria-selected', 'true')
  await context.close()
})

test('a season opens from its production\'s facts and lists its productions', async ({ page }) => {
  await visit(page, `/console/programme/productions/${productionId}`)
  await page.getByRole('link', { name: `Paged Season ${RUN}` }).click()
  await expect(page).toHaveURL(new RegExp(`/console/programme/seasons/${seasonId}`))
  await expect(page.getByRole('heading', { level: 1 })).toContainText(`Paged Season ${RUN}`)
  await expect(page.getByRole('link', { name: new RegExp(`Paged Play ${RUN}`) })).toHaveAttribute('href', `/console/programme/productions/${productionId}`)
  await noViolations(page)
  // Changing it stays in the console: Seasons opens with this season's dialog.
  await page.getByRole('link', { name: 'Edit season' }).click()
  await expect(page).toHaveURL(/\/console\/programme\/seasons\?edit=/)
  await expect(page.getByRole('dialog').getByRole('textbox', { name: 'Name' })).toHaveValue(`Paged Season ${RUN}`)
})

test('a venue\'s space opens its window from the row, and the row\'s menu keeps the rest', async ({ page }) => {
  await visit(page, `/admin/modules/core/venues/${venueId}`)
  const spaces = page.getByRole('list', { name: 'Spaces' })
  await spaces.getByRole('button', { name: new RegExp(`^Paged Hall ${RUN}`) }).click()
  const window = page.getByRole('dialog', { name: 'Edit space' })
  await expect(window.getByRole('textbox', { name: 'Name' })).toHaveValue(`Paged Hall ${RUN}`)
  await noViolations(page)
  await page.keyboard.press('Escape')
  await expect(window).toHaveCount(0)
  await spaces.getByRole('button', { name: `Actions for Paged Hall ${RUN}` }).click()
  await expect(page.getByRole('menuitem', { name: 'Archive' })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: 'Edit' })).toHaveCount(0)
})
