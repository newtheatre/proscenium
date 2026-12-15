// Governance's feedback (GV-10, GV-11): a report sent from the console's bar with Send feedback, then
// found in the Feedback queue, acknowledged and marked done. Each screen passes axe.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const grant = (ability: string) => ({ ability, via: 'test' })
const stamp = Date.now()
const ADMIN = ['core.settings.manage', 'core.modules.manage', 'core.account.create', 'governance.feedback.triage', 'governance.document.view']
const triager = { kind: 'person', accountId: `acc_feedback_${stamp}`, name: 'Fay Triager', assurance: 'strong', reassertedAt: stamp, grants: ADMIN.map(grant) }
const as = (actor: object) => ({ 'x-test-actor': JSON.stringify(actor) })
const words = `The documents list did not load ${stamp}`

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
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', extraHTTPHeaders: as(triager) })
  const send = async (method: 'put' | 'post', url: string, data: object) => {
    const response = await api[method](url, { data, headers: { 'idempotency-key': crypto.randomUUID() } })
    expect(response.ok(), `${url}: ${await response.text()}`).toBe(true)
    return response.json()
  }
  await send('put', '/api/core/settings', { changes: [{ key: 'core.rate-limits.default', value: { count: 10000, per: '1m' } }], confirm: true })
  await send('put', '/api/core/modules/governance', { on: true })
  // A real account, so the queue names who handled a report rather than "Former member".
  triager.accountId = (await send('post', '/api/core/accounts', { name: 'Fay Triager', address: `fay.${stamp}@example.org` })).id
  await api.dispose()
})

test.describe.serial('feedback', () => {
  test('a report is sent from the console bar', async ({ browser }) => {
    const page = await (await browser.newContext({ extraHTTPHeaders: as(triager) })).newPage()
    await visit(page, '/console/governance/documents')
    await page.getByRole('button', { name: 'Send feedback' }).click()
    const sheet = page.getByRole('dialog')
    await expect(sheet.getByText('The page you are on goes with it.')).toBeVisible()
    await sheet.getByRole('button', { name: 'Send' }).click()
    await expect(sheet.getByText('This is needed.')).toBeVisible()
    await sheet.getByLabel('What happened, or what would help').fill(words)
    await noViolations(page)
    await sheet.getByRole('button', { name: 'Send' }).click()
    await expect(page.getByText('Thanks, sent to the people who look after this system', { exact: true })).toBeVisible()
    await expect(sheet).toBeHidden()
    await page.context().close()
  })

  test('the queue shows it, and it is acknowledged then marked done', async ({ browser }) => {
    const page = await (await browser.newContext({ extraHTTPHeaders: as(triager) })).newPage()
    await visit(page, '/console/governance/feedback')
    await expect(page.getByRole('heading', { name: 'Feedback', level: 1 })).toBeVisible()
    const row = page.getByRole('listitem').filter({ hasText: words })
    await expect(row).toContainText('/console/governance/documents')
    await expect(row).toContainText('New')
    await noViolations(page)

    await row.getByRole('button', { name: /Actions for the report/ }).click()
    await page.getByRole('menuitem', { name: 'Acknowledge' }).click()
    await expect(page.getByText('Report acknowledged', { exact: true })).toBeVisible()
    await expect(row).toContainText('Acknowledged')
    await expect(row).toContainText('Fay Triager')

    await row.getByRole('button', { name: /Actions for the report/ }).click()
    await page.getByRole('menuitem', { name: 'Mark done' }).click()
    const confirm = page.getByRole('dialog', { name: 'Mark this report done?' })
    await confirm.getByLabel('Note').fill('Fixed in the next release.')
    await noViolations(page)
    await confirm.getByRole('button', { name: 'Mark done' }).click()
    await expect(page.getByText('Report marked done', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: /Done and dismissed/ }).click()
    await expect(page.getByRole('listitem').filter({ hasText: words })).toContainText('Done')
    await page.context().close()
  })
})
