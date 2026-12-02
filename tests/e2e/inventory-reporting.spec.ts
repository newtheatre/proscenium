// The insurance schedule in a real browser (INV-42): a finance officer downloads it from the items
// list's menu and it holds the item with its value. The list has no accessibility violations.
import { createHash } from 'node:crypto'
import { test, expect, type APIRequestContext } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const person = (accountId: string, name: string, abilities: string[]) => ({ kind: 'person', accountId, name, assurance: 'strong', reassertedAt: Date.now(), grants: abilities.map(grant) })
const lead = person('acc_schedulelead', 'Schedule Lead', ['core.settings.manage', 'core.modules.manage', 'inventory.setup.manage', 'inventory.item.edit'])
const officer = person('acc_scheduleofficer', 'Finance Officer', ['inventory.item.export'])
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

test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(lead) })
  await api.put('/api/core/settings', { data: { changes: [{ key: 'core.rate-limits.default', value: 10000 }] } })
  expect((await api.put('/api/core/modules/inventory', { data: { on: true } })).ok()).toBe(true)
  const { departmentId } = await write(api, '/api/inventory/departments', { name: `Sound ${stamp}`, tagPrefix: `S${letters(stamp)}`, lendsTo: 'anyone' })
  const { categoryId } = await write(api, '/api/inventory/categories', { departmentId, name: `Desks ${stamp}` })
  const { locationId } = await write(api, '/api/inventory/locations', { name: `Sound store ${stamp}` })
  await write(api, `/api/inventory/categories/${categoryId}/items`, { homeLocationId: locationId, condition: 'good', lendable: true, ownership: 'owned', tracking: 'individual', name: `Mixing desk ${stamp}`, replacementValue: 240000 })
  await api.dispose()
})

test.use(as(officer))

test('a finance officer downloads the insurance schedule from the items list', async ({ page }) => {
  await page.goto('/console/inventory')
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
  await expect(page.getByRole('heading', { name: 'Items', level: 1 })).toBeVisible()
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(results.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])
  await expect(async () => {
    await page.getByRole('button', { name: 'More actions', exact: true }).click()
    await expect(page.getByRole('menuitem', { name: 'Download insurance schedule' })).toBeVisible({ timeout: 1000 })
  }).toPass()
  // The browser's own download does not carry the test sign-in header, so the file is fetched as the page would.
  const link = page.getByRole('menuitem', { name: 'Download insurance schedule' })
  await expect(link).toHaveAttribute('download', 'inventory-schedule.csv')
  const response = await page.request.get(await link.getAttribute('href') ?? '')
  expect(response.headers()['content-disposition']).toContain('inventory-schedule.csv')
  const text = await response.text()
  expect(text).toContain(`Mixing desk ${stamp}`)
  expect(text).toContain('2400.00')
})
