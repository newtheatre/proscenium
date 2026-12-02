// Inspections in a real browser (S7, S2; INV-28 to INV-31): the due list, a session that fails one
// lantern and passes another, and the item page bringing the failed one back once its fault is fixed.
import { createHash } from 'node:crypto'
import { test, expect, type APIRequestContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const actor = (accountId: string, name: string, abilities: string[]) => ({ kind: 'person', accountId, name, assurance: 'strong', reassertedAt: Date.now(), grants: abilities.map(grant) })
const lead = actor('acc_kittester', 'Pat Tester', ['core.settings.manage', 'core.modules.manage', 'inventory.setup.manage', 'inventory.item.edit', 'inventory.inspection.record'])
const as = (who: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(who) } })
const stamp = Date.now() % 17_576
// The whole body goes into the key, so two specs that share a stamp never share a key.
const digest = (data: object) => createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0, 16)
const letters = (n: number) => [Math.floor(n / 676), Math.floor(n / 26) % 26, n % 26].map(i => String.fromCharCode(65 + i)).join('')
const write = async (api: APIRequestContext, path: string, data: object) => {
  const response = await api.post(path, { data, headers: { 'idempotency-key': `e2e-${path}-${stamp}-${digest(data)}` } })
  expect(response.ok(), await response.text()).toBe(true)
  return response.json()
}
const kindName = `Bench test ${stamp}`
let kindId = ''
let tags: string[] = []
let failedId = ''

test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(lead) })
  await api.put('/api/core/settings', { data: { changes: [{ key: 'core.rate-limits.default', value: 10000 }] } })
  expect((await api.put('/api/core/modules/inventory', { data: { on: true } })).ok()).toBe(true)
  kindId = (await write(api, '/api/inventory/inspection-kinds', { name: kindName, description: null, intervalDays: 365, certificate: 'none', contractorAllowed: true, blocksWhenOverdue: true, inspectorRequirements: [] })).kindId
  const { departmentId } = await write(api, '/api/inventory/departments', { name: `Lighting ${stamp}`, tagPrefix: `I${letters(stamp)}`, lendsTo: 'members' })
  const { categoryId } = await write(api, '/api/inventory/categories', { departmentId, name: `Lanterns ${stamp}`, kindIds: [kindId] })
  const { locationId } = await write(api, '/api/inventory/locations', { name: `Lighting store ${stamp}` })
  const { itemIds } = await write(api, `/api/inventory/categories/${categoryId}/items`, { homeLocationId: locationId, condition: 'good', lendable: true, ownership: 'owned', tracking: 'individual', name: `Fresnel ${stamp}`, count: 2 })
  failedId = itemIds[0]
  tags = await Promise.all(itemIds.map(async (id: string) => (await (await api.get(`/api/inventory/items/${id}`)).json()).item.tag as string))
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

test.use(as(lead))

test('lists what is due by kind, and runs a session over two lanterns', async ({ page }) => {
  await visit(page, '/console/inventory/inspections')
  const section = page.getByRole('region', { name: kindName })
  await expect(section.getByText(tags[0]!)).toBeVisible()
  await noViolations(page)
  await section.getByRole('link', { name: 'Start a session' }).click()
  await expect(page.getByRole('heading', { name: `${kindName} session` })).toBeVisible()
  const scan = page.getByLabel('Scan a label or type a tag')
  await scan.fill(tags[0]!)
  await scan.press('Enter')
  await page.getByLabel('What failed').fill('Cracked lens')
  await noViolations(page)
  await page.getByRole('button', { name: 'Fail' }).click()
  await expect(page.getByText('Failed, and taken out of service', { exact: true })).toBeVisible()
  await scan.fill(tags[1]!)
  await scan.press('Enter')
  await page.getByRole('button', { name: 'Pass' }).click()
  await expect(page.getByText('2 done this session')).toBeVisible()
  await noViolations(page)
})

test('the item page shows the failed result and corrects it to a pass', async ({ page }) => {
  await visit(page, `/console/inventory/items/${failedId}`)
  await page.getByRole('tab', { name: 'Inspections' }).click()
  await expect(page.getByText('Retest')).toBeVisible()
  await noViolations(page)
  await page.getByRole('button', { name: `Actions for this ${kindName} result` }).click()
  await page.getByRole('menuitem', { name: 'Correct this result' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: `Correct a ${kindName} result` })).toBeVisible()
  await noViolations(page)
  await dialog.getByRole('button', { name: 'Save result' }).click()
  await expect(page.getByText('Passed, but still out of service', { exact: true })).toBeVisible()
  await expect(page.getByText('Corrected')).toBeVisible()
})
