// Admin › Checklists in a real browser (ui-review proposal of 6 December 2026): a checklist, items and
// all, is added and changed on a page of its own rather than in a window over the list.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const manager = {
  kind: 'person', accountId: 'acc_fohchecklists', name: 'Cass Lists', assurance: 'strong', reassertedAt: Date.now(),
  grants: ['core.settings.manage', 'core.modules.manage', 'front-of-house.checklist.manage', 'front-of-house.duty.manage'].map(grant),
}
const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })
const stamp = Date.now() % 1_000_000
const name = `Opening ${stamp}`
const LIST = '/admin/modules/front-of-house/checklists'

test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(manager) })
  const on = await api.put('/api/core/modules/front-of-house', { data: { on: true } })
  expect(on.ok(), await on.text()).toBe(true)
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

test('a checklist is added and changed on its own page, and leaving with changes asks first', async ({ page }) => {
  await visit(page, LIST)
  await page.getByRole('link', { name: 'Add checklist' }).first().click()
  await expect(page).toHaveURL(`${LIST}/new`)
  await expect(page.getByRole('heading', { level: 1, name: 'Add a checklist' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await noViolations(page)
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill(name)
  await page.getByRole('textbox', { name: 'What item 1 asks for' }).fill('Fire doors clear')
  await page.getByRole('button', { name: 'Add checklist' }).click()
  await expect(page).toHaveURL(LIST)

  await page.getByRole('link', { name: new RegExp(`^${name}`) }).click()
  await expect(page.getByRole('heading', { level: 1, name: `Change ${name}` })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'What item 1 asks for' })).toHaveValue('Fire doors clear')
  await page.getByRole('button', { name: 'Add an item' }).click()
  await page.getByRole('textbox', { name: 'What item 2 asks for' }).fill('Torch by the door')
  // Leaving with the new item unsaved asks once; staying keeps it.
  await page.getByRole('link', { name: 'Checklists' }).first().click()
  const ask = page.getByRole('dialog')
  await expect(ask).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(new RegExp(`${LIST}/[^/]+$`))
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page).toHaveURL(LIST)
  await expect(page.getByRole('link', { name: new RegExp(`^${name}`) })).toContainText('2 items')
})
