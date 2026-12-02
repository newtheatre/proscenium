// Faults in a real browser (S8; INV-36, INV-37): a volunteer reports an unsafe fault by tag, the
// department's lead finds it in the repair queue, marks it repaired and the item comes back into
// service. Each screen has no accessibility violations.
import { createHash } from 'node:crypto'
import { test, expect, type APIRequestContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const person = (accountId: string, name: string, abilities: string[]) => ({ kind: 'person', accountId, name, assurance: 'strong', reassertedAt: Date.now(), grants: abilities.map(grant) })
const lead = person('acc_faultlead', 'Fault Lead', ['core.settings.manage', 'core.modules.manage', 'inventory.setup.manage', 'inventory.item.edit', 'inventory.fault.manage'])
const volunteer = person('acc_faultspotter', 'Fault Spotter', ['inventory.fault.report'])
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
let tag = ''

test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(lead) })
  await api.put('/api/core/settings', { data: { changes: [{ key: 'core.rate-limits.default', value: 10000 }] } })
  expect((await api.put('/api/core/modules/inventory', { data: { on: true } })).ok()).toBe(true)
  const { departmentId } = await write(api, '/api/inventory/departments', { name: `Props ${stamp}`, tagPrefix: `P${letters(stamp)}`, lendsTo: 'anyone' })
  const { categoryId } = await write(api, '/api/inventory/categories', { departmentId, name: `Furniture ${stamp}` })
  const { locationId } = await write(api, '/api/inventory/locations', { name: `Props store ${stamp}` })
  const { itemIds } = await write(api, `/api/inventory/categories/${categoryId}/items`, { homeLocationId: locationId, condition: 'good', lendable: true, ownership: 'owned', tracking: 'individual', name: `Chaise ${stamp}` })
  tag = (await (await api.get(`/api/inventory/items/${itemIds[0]}`)).json() as { item: { tag: string } }).item.tag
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

test.describe('a volunteer', () => {
  test.use(as(volunteer))
  test('reports an unsafe fault by the item\'s tag', async ({ page }) => {
    await visit(page, '/console/inventory/faults/new')
    await expect(page.getByRole('heading', { name: 'Report a fault', level: 1 })).toBeVisible()
    await noViolations(page)
    await page.getByLabel('Item').fill(tag)
    await page.getByRole('button', { name: 'Find' }).click()
    await expect(page.getByText(`${tag} · Chaise ${stamp}`)).toBeVisible()
    await page.getByLabel('What is wrong').fill('A leg has snapped off')
    await page.getByRole('button', { name: 'Report a fault' }).click()
    await expect(page.getByText('Fault reported. The department has been told.', { exact: true })).toBeVisible()
  })
})

test.describe('the department\'s lead', () => {
  test.use(as(lead))
  test('finds it in the repair queue, marks it repaired, and the item is back in service', async ({ page }) => {
    await visit(page, '/console/inventory/faults')
    await expect(page.getByRole('heading', { name: 'Faults', level: 1 })).toBeVisible()
    await noViolations(page)
    await page.getByText(`${tag} · Chaise ${stamp}`).click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText(`Fault: ${tag}`)
    await expect(page.getByText('A leg has snapped off')).toBeVisible()
    await noViolations(page)
    await page.getByRole('button', { name: 'Mark repaired' }).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('What was done').fill('Leg glued and clamped')
    await dialog.getByRole('button', { name: 'Mark repaired' }).click()
    await expect(page.getByText('Done, and back in service', { exact: true })).toBeVisible()
    await expect(page.getByText('Repaired', { exact: true }).first()).toBeVisible()
  })
})
