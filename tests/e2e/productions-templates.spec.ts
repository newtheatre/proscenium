// Production templates (S11, PD-11): a production manager makes a template, lands on it, and renames it
// from the page's menu. Axe on the name dialogue.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const stamp = Date.now()
const grant = (ability: string) => ({ ability, via: 'test' })
const manager = { kind: 'person', accountId: `acc_templates_${stamp}`, name: 'Pat Manager', assurance: 'strong', reassertedAt: stamp, grants: ['core.modules.manage', 'core.settings.manage', 'productions.template.manage'].map(grant) }
const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })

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

test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(manager) })
  const response = await api.put('/api/core/modules/productions', { data: { on: true }, headers: { 'idempotency-key': crypto.randomUUID() } })
  expect(response.ok(), await response.text()).toBe(true)
  await api.dispose()
})
test.use(as(manager))

test('makes a template and renames it', async ({ page }) => {
  await visit(page, '/admin/modules/productions/templates')
  await page.getByRole('button', { name: 'New template' }).click()
  const made = page.getByRole('dialog', { name: 'New template' })
  await made.getByLabel('Name').fill(`Studio play ${stamp}`)
  await made.getByRole('button', { name: 'Create' }).click()
  await expect(page.getByRole('heading', { level: 2, name: `Studio play ${stamp}` })).toBeVisible()

  await page.getByRole('button', { name: 'More actions' }).filter({ visible: true }).click()
  await page.getByRole('menuitem', { name: 'Rename' }).click()
  const rename = page.getByRole('dialog', { name: 'Rename' })
  await expect(rename.getByLabel('Name')).toHaveValue(`Studio play ${stamp}`)
  await noViolations(page)
  await rename.getByLabel('Name').fill(`Studio drama ${stamp}`)
  await rename.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText(`Renamed Studio drama ${stamp}`, { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: `Studio drama ${stamp}` })).toBeVisible()
})
