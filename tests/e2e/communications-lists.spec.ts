// Communications' Lists (S6, S7; COM-01, COM-02) in a real browser: a new list from its window, its
// page with the details and the consent wording, a new version of the wording, and archiving it.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const owner = { kind: 'person', accountId: 'acc_e2eowner', name: 'Browser Tests', assurance: 'strong', reassertedAt: Date.now(), grants: ['core.modules.manage', 'core.settings.manage'].map(ability => ({ ability, via: 'test' })) }
const staff = { kind: 'person', accountId: `acc_comms${Date.now() % 1_000_000}`, name: 'Cass Comms', assurance: 'strong', reassertedAt: Date.now(), grants: ['communications.list.manage'].map(ability => ({ ability, via: 'test' })) }
const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })
const shots = process.env.SHOTS_DIR

async function visit(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
}
const noViolations = async (page: Page) => {
  await page.mouse.move(0, 0)
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter(a => a.effect?.getComputedTiming().iterations !== Infinity)
    .map(a => a.finished.catch(() => null))))
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])
}
const shot = async (page: Page, name: string) => {
  if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true })
}

test.describe.configure({ mode: 'serial' })

test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(owner) })
  const response = await api.put('/api/core/modules/communications', { data: { on: true } })
  expect(response.status(), await response.text()).toBe(200)
  await api.dispose()
})

test.describe('staff with the lists', () => {
  test.use(as(staff))
  const name = `Season news ${Date.now() % 100_000}`

  test('make a list, give it a wording, publish a second version and archive it', async ({ page }) => {
    await visit(page, '/console/communications/lists')
    await expect(page.getByRole('heading', { level: 1, name: 'Lists' })).toBeVisible()
    await page.getByRole('button', { name: 'New list' }).click()
    const dialog = page.getByRole('dialog', { name: 'New list' })
    await dialog.getByRole('button', { name: 'Create list' }).click()
    await expect(dialog.getByLabel('Name')).toHaveAttribute('aria-invalid', 'true')
    await dialog.getByLabel('Name').fill(name)
    await expect(dialog.getByLabel('Key')).toHaveValue(/^season-news-\d+$/)
    await expect(dialog.getByLabel('Key')).not.toHaveAttribute('aria-invalid', 'true')
    await dialog.getByLabel('Description').fill('What is on next, a month at a time.')
    await shot(page, 'lists-new')
    await noViolations(page)
    await dialog.getByRole('button', { name: 'Create list' }).click()

    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
    await expect(page.getByText('They asked to be')).toBeVisible()
    await noViolations(page)
    await shot(page, 'list-overview')

    await page.getByRole('tab', { name: 'Consent wording' }).click()
    await expect(page.getByText('No consent wording yet')).toBeVisible()
    await page.getByLabel('What people agree to').fill('Send me news of shows.')
    await page.getByRole('button', { name: 'Publish wording' }).click()
    await expect(page.getByText('Version 1, from')).toBeVisible()
    await page.getByLabel('What people agree to').fill('Send me news of shows and offers.')
    await page.getByRole('button', { name: 'Publish wording' }).click()
    await expect(page.getByText('Version 2, from')).toBeVisible()
    await expect(page.locator('blockquote')).toHaveText('Send me news of shows and offers.')
    await noViolations(page)
    await shot(page, 'list-wording')

    await page.getByRole('button', { name: `More actions for ${name}` }).click()
    await page.getByRole('menuitem', { name: 'Archive list' }).click()
    await page.getByRole('dialog', { name: /^Archive/ }).getByRole('button', { name: 'Archive list' }).click()
    await expect(page.getByText('Archived').first()).toBeVisible()

    await visit(page, '/console/communications/lists')
    await page.getByRole('button', { name: /Archived/ }).click()
    await expect(page.getByRole('link', { name: new RegExp(name) })).toBeVisible()
    await shot(page, 'lists')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('link', { name: new RegExp(name) }).click()
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
    await noViolations(page)
    await shot(page, 'list-phone')
  })
})

test.describe('someone who may only read the lists', () => {
  const reader = { ...staff, accountId: `acc_reader${Date.now() % 1_000_000}`, name: 'Rae Reader', grants: [{ ability: 'communications.list.read', via: 'test' }] }
  test.use(as(reader))

  test('sees the lists with no New list button', async ({ page }) => {
    await visit(page, '/console/communications/lists')
    await expect(page.getByRole('heading', { level: 1, name: 'Lists' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'New list' })).toHaveCount(0)
    await noViolations(page)
  })
})
