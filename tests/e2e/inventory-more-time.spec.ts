// More time in a real browser (S5, S14; INV-26, L10): a member asks to keep a loan longer, and the
// department extends it from the loan page. Each screen has no accessibility violations.
import { createHash } from 'node:crypto'
import { test, expect, type APIRequestContext, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const actor = (accountId: string, name: string, abilities: string[]) => ({ kind: 'person', accountId, name, assurance: 'strong', reassertedAt: Date.now(), grants: abilities.map(grant) })
const lead = actor('acc_kitlender', 'Props Lead', ['core.settings.manage', 'core.modules.manage', 'inventory.setup.manage', 'inventory.item.edit', 'inventory.loan.approve'])
// The members' area opens only to a member; with Membership on, that is the fact, not a sign-in.
const borrower = { ...actor('acc_kitkeeper', 'Kit Keeper', ['inventory.loan.request']), facts: ['core.member'] }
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
const isoDay = (ahead: number) => new Date(Date.now() + ahead * 86_400_000).toISOString().slice(0, 10)
// A day some way ahead, as typed into a British date field: day, month, year.
const typed = (ahead: number) => isoDay(ahead).split('-').reverse().join('')
let loanId = ''

test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', ...as(lead) })
  await api.put('/api/core/settings', { data: { changes: [{ key: 'core.rate-limits.default', value: 10000 }] } })
  expect((await api.put('/api/core/settings', { data: { changes: [{ key: 'core.locale.time-zone', value: 'Europe/London' }], confirm: true } })).ok()).toBe(true)
  expect((await api.put('/api/core/modules/inventory', { data: { on: true } })).ok()).toBe(true)
  const { departmentId } = await write(api, '/api/inventory/departments', { name: `Props ${stamp}`, tagPrefix: `M${letters(stamp)}`, lendsTo: 'members' })
  const { categoryId } = await write(api, '/api/inventory/categories', { departmentId, name: `Hand props ${stamp}` })
  const { locationId } = await write(api, '/api/inventory/locations', { name: `Props store ${stamp}` })
  const { itemIds: [itemId] } = await write(api, `/api/inventory/categories/${categoryId}/items`, { homeLocationId: locationId, condition: 'good', lendable: true, ownership: 'owned', tracking: 'individual', name: `Lantern ${stamp}` })
  loanId = (await write(api, '/api/inventory/loans', { departmentId, kind: 'member', borrowerAccountId: borrower.accountId, startsOn: isoDay(2), dueBackOn: isoDay(6), itemIds: [itemId] })).loanId
  await api.dispose()
})

async function visit(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
}
async function noViolations(page: Page) {
  // A dialog still fading in is not what the page settles to.
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter(a => a.effect?.getComputedTiming().iterations !== Infinity)
    .map(a => a.finished.catch(() => null))))
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(results.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])
}

test.describe('the borrower', () => {
  test.use(as(borrower))
  test('asks for more time on an agreed loan', async ({ page }) => {
    await visit(page, `/members/kit/loans/${loanId}`)
    await page.getByRole('button', { name: 'Ask for more time' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('spinbutton').first().click()
    await page.keyboard.type(typed(9))
    await noViolations(page)
    await dialog.getByRole('button', { name: 'Ask for more time' }).click()
    await expect(page.getByText(/The department will tell you\./)).toBeVisible()
    await noViolations(page)
  })
})

test.describe('the department', () => {
  test.use(as(lead))
  test('extends the loan to the date asked for', async ({ page }) => {
    await visit(page, `/console/inventory/loans/${loanId}`)
    await expect(page.getByText(/More time asked for/)).toBeVisible()
    await noViolations(page)
    await page.getByRole('button', { name: /^Extend to/ }).click()
    await expect(page.getByText('Due date changed', { exact: true })).toBeVisible()
    await expect(page.getByText(/More time asked for/)).toHaveCount(0)
  })
})
