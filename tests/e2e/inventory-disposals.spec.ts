// Disposals in a real browser (S9; INV-38, INV-39): a lead proposes an item's disposal from its page,
// a second person approves it from the disposals list, and the lead marks it gone. Each screen has
// no accessibility violations.
import { createHash } from 'node:crypto'
import { test, expect, type APIRequestContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const person = (accountId: string, name: string, abilities: string[]) => ({ kind: 'person', accountId, name, assurance: 'strong', reassertedAt: Date.now(), grants: abilities.map(grant) })
const lead = person('acc_disposallead', 'Disposal Lead', ['core.settings.manage', 'core.modules.manage', 'inventory.setup.manage', 'inventory.item.edit'])
const manager = person('acc_disposalmanager', 'Technical Manager', ['inventory.item.view', 'inventory.disposal.approve'])
const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })
const stamp = Date.now() % 17_576
// The whole body goes into the key, so two specs that share a stamp never share a key.
const digest = (data: object) => createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0, 16)
const letters = (n: number) => [Math.floor(n / 676), Math.floor(n / 26) % 26, n % 26].map(i => String.fromCharCode(65 + i)).join('')
const write = async (api: APIRequestContext, path: string, data: object) => {
  const response = await api.post(path, { data, headers: { 'idempotency-key': `e2e-${path}-${stamp}-${digest(data)}` } })
  expect(response.ok(), await response.text()).toBe(true)
  return response.json()
}
let itemId = ''

test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(lead) })
  await api.put('/api/core/settings', { data: { changes: [{ key: 'core.rate-limits.default', value: 10000 }] } })
  expect((await api.put('/api/core/modules/inventory', { data: { on: true } })).ok()).toBe(true)
  const { departmentId } = await write(api, '/api/inventory/departments', { name: `Set ${stamp}`, tagPrefix: `S${letters(stamp)}`, lendsTo: 'anyone' })
  const { categoryId } = await write(api, '/api/inventory/categories', { departmentId, name: `Flats ${stamp}` })
  const { locationId } = await write(api, '/api/inventory/locations', { name: `Scene dock ${stamp}` })
  itemId = (await write(api, `/api/inventory/categories/${categoryId}/items`, { homeLocationId: locationId, condition: 'damaged', lendable: true, ownership: 'owned', tracking: 'individual', name: `Rostrum ${stamp}` })).itemIds[0]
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

test.describe.configure({ mode: 'serial' })

test.describe('the department\'s lead', () => {
  test.use(as(lead))
  test('proposes the item\'s disposal from its page', async ({ page }) => {
    await visit(page, `/console/inventory/items/${itemId}`)
    await expect(page.getByRole('heading', { level: 1 })).toContainText(`Rostrum ${stamp}`)
    await expect(async () => {
      await page.getByRole('button', { name: /^More actions/ }).click()
      await page.getByRole('menuitem', { name: 'Dispose of it' }).click({ timeout: 2000 })
    }).toPass()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('combobox', { name: 'How it goes' }).click()
    await page.getByRole('option', { name: 'Donated' }).click()
    await dialog.getByLabel('Who it goes to').fill('Leamington Youth Theatre')
    await noViolations(page)
    await dialog.getByRole('button', { name: 'Dispose of it' }).click()
    await expect(page.getByText('Proposed for disposal, waiting for approval')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Approve' })).toHaveCount(0)
  })
})

test.describe('a second person', () => {
  test.use(as(manager))
  test('approves it from the disposals list', async ({ page }) => {
    await visit(page, '/console/inventory/disposals')
    await expect(page.getByRole('heading', { name: 'Disposals', level: 1 })).toBeVisible()
    await noViolations(page)
    const row = page.getByRole('listitem').filter({ hasText: `Rostrum ${stamp}` })
    await row.getByRole('button', { name: 'Approve' }).click()
    await expect(page.getByRole('heading', { name: 'Approved, waiting to go' })).toBeVisible()
  })
})

test.describe('the lead again', () => {
  test.use(as(lead))
  test('marks it gone once it has left, and the item is disposed of', async ({ page }) => {
    await visit(page, `/console/inventory/items/${itemId}`)
    await expect(page.getByText('Disposal approved, waiting to go')).toBeVisible()
    await page.getByRole('button', { name: 'Mark as gone' }).click()
    await expect(page.getByText('Disposed of').first()).toBeVisible()
    await noViolations(page)
  })
})
