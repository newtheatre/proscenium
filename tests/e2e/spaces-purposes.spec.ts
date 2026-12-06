// A room booking purpose as a page of its own (SP-07, SP-09): added from Purposes, changed on its page,
// which lists the rooms and resources that take it. In Admin the module's name is the h1, the page's an h2.
import { test, expect, type APIRequestContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const stamp = Date.now() % 1_000_000
const grants = (abilities: string[]) => abilities.map(ability => ({ ability, via: 'test' }))
const manager = { kind: 'person', accountId: 'acc_e2eowner', name: 'Browser Tests', assurance: 'strong', reassertedAt: Date.now(), facts: ['core.member'], grants: grants(['core.modules.manage', 'core.settings.manage', 'spaces.bookable.manage', 'spaces.purpose.manage']) }
const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })
const write = async (api: APIRequestContext, method: 'post' | 'put', path: string, data: object) => {
  const response = await api[method](path, { data, headers: { 'idempotency-key': crypto.randomUUID() } })
  expect(response.ok(), await response.text()).toBe(true)
  return response.json()
}
const name = `Dance call ${stamp}`
const van = `Lighting van ${stamp}`

async function visit(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
}
async function noViolations(page: Page) {
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter(a => a.effect?.getComputedTiming().iterations !== Infinity)
    .map(a => a.finished.catch(() => null))))
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(results.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])
}

test.describe.configure({ mode: 'serial' })
test.use(as(manager))

test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(manager) })
  await write(api, 'put', '/api/core/settings', { changes: [{ key: 'core.rate-limits.default', value: { count: 10000, per: '1m' } }], confirm: true })
  await write(api, 'put', '/api/core/modules/spaces', { on: true })
  await write(api, 'post', '/api/spaces/bookables', { name: van, control: 'own' })
  await api.dispose()
})

test('adds a purpose on its own page', async ({ page }) => {
  await visit(page, '/admin/modules/spaces/purposes')
  await page.getByRole('link', { name: 'Add a purpose' }).click()
  await expect(page).toHaveURL(/\/admin\/modules\/spaces\/purposes\/new$/)
  await expect(page.getByRole('heading', { name: 'Add a purpose', level: 2 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Limits and rules' })).toBeVisible()
  await noViolations(page)
  await page.getByRole('textbox', { name: 'Name' }).fill(name)
  await page.getByRole('button', { name: 'Add a purpose' }).click()
  await expect(page.getByText(`${name} added`, { exact: true })).toBeVisible()
  await expect(page).toHaveURL(/\/admin\/modules\/spaces\/purposes$/)
})

test('opens a purpose\'s page from its row, with the rooms that take it, and saves a change', async ({ page }) => {
  await visit(page, '/admin/modules/spaces/purposes')
  await page.getByRole('button', { name: `Actions for ${name}` }).click()
  await page.getByRole('menuitem', { name: 'Edit' }).click()
  await expect(page.getByRole('heading', { name, level: 2 })).toBeVisible()
  const rooms = page.getByRole('list', { name: 'Rooms and resources that take it' })
  await expect(rooms.getByRole('link', { name: new RegExp(van) })).toBeVisible()
  await noViolations(page)
  await page.getByRole('textbox', { name: 'Name' }).fill(`${name} and movement`)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText(`${name} and movement saved`, { exact: true })).toBeVisible()
})
