// Admin > Audit log in a real browser: a person's change is listed with who, what and what allowed
// it, opens to the whole change, and both screens have no accessibility violations.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const BASE = 'http://localhost:8788'
const grant = (ability: string) => ({ ability, via: 'test' })
const as = (actor: object) => ({ extraHTTPHeaders: { 'x-test-actor': JSON.stringify(actor) } })
const strong = { assurance: 'strong', reassertedAt: Date.now() }
const auditor = { kind: 'person', accountId: 'acc_auditlogreader', name: 'Aud Itor', ...strong, grants: ['core.audit.view', 'audit.log.export', 'core.account.read'].map(grant) }
const RUN = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const title = `The Audit Play ${RUN}`
let producerId = ''

test.beforeAll(async ({ playwright }) => {
  const admin = await playwright.request.newContext({ baseURL: BASE, ...as({ kind: 'person', accountId: 'acc_auditlogadmin', name: 'Admin', ...strong, grants: [grant('core.account.create'), grant('core.settings.manage')] }) })
  await admin.put('/api/core/settings', { data: { changes: [{ key: 'core.rate-limits.default', value: 10000 }] } })
  const made = await (await admin.post('/api/core/accounts', { data: { name: 'Priya Producer', address: `priya.${RUN}@example.org` } })).json() as { id: string }
  producerId = made.id
  await admin.dispose()
  const producer = await playwright.request.newContext({ baseURL: BASE, ...as({ kind: 'person', accountId: made.id, name: 'Priya Producer', ...strong, grants: [grant('core.production.create')] }) })
  expect((await producer.post('/api/core/productions', { data: { title, kind: 'own' } })).ok()).toBe(true)
  await producer.dispose()
})
test.use(as(auditor))

async function visit(page: Page, url: string) {
  await page.goto(url)
  await page.waitForFunction(() => (window as unknown as { useNuxtApp?: () => { isHydrating: boolean } }).useNuxtApp?.().isHydrating === false)
}
const noViolations = async (page: Page) => expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])

test('lists a change with who made it, what it did and what allowed it, and opens it', async ({ page }) => {
  await visit(page, '/admin/audit')
  await expect(page.getByRole('heading', { level: 1, name: 'Audit log' })).toBeVisible()
  const row = page.getByRole('row').filter({ hasText: title })
  await expect(row).toContainText('Priya Producer')
  await expect(row).toContainText('Start a production')
  await expect(page.getByRole('button', { name: /^Export .* as CSV$/ })).toBeVisible()
  await noViolations(page)

  await row.getByRole('link').first().click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText(title)
  await expect(page.getByRole('heading', { name: 'Tables written' })).toBeVisible()
  await expect(page.getByText('core_productions')).toBeVisible()
  await noViolations(page)
})

test('is closed to someone who may not view the audit trail', async ({ browser }) => {
  const context = await browser.newContext(as({ kind: 'person', accountId: 'acc_auditlognobody', name: 'No Body', ...strong, grants: [grant('core.settings.manage')] }))
  const page = await context.newPage()
  const response = await page.request.get('/api/audit/activity')
  expect(response.status()).toBe(403)
  await context.close()
})

test('shows on a person\'s page what they did, each opening its change', async ({ page }) => {
  await visit(page, `/console/people/${producerId}?tab=audit.account`)
  await expect(page.getByRole('heading', { name: 'Activity' })).toBeVisible()
  const entry = page.getByRole('link').filter({ hasText: title })
  await expect(entry).toContainText('They did this')
  await expect(page.getByRole('link', { name: 'Open in the audit log' })).toHaveAttribute('href', `/admin/audit?person=${producerId}`)
  await noViolations(page)
  await entry.first().click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText(title)
})
