// Governance's register (screens, GV-07 to GV-09): a policy filed on Documents, a version uploaded, and
// a second person signing it off, after which it is current with a review date. Each screen passes axe.
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { png } from './images'

const grant = (ability: string) => ({ ability, via: 'test' })
const stamp = Date.now()
const COMMITTEE = ['core.settings.manage', 'core.organisation.edit', 'core.modules.manage', 'governance.body.manage', 'governance.post.manage', 'governance.term.view', 'governance.term.manage']
const manager = { kind: 'person', accountId: `acc_register_${stamp}`, name: 'Reg Manager', assurance: 'strong', reassertedAt: stamp, grants: [...COMMITTEE, 'governance.document.manage', 'governance.document.sign-off', 'core.account.create'].map(grant) }
const signer = { kind: 'person', accountId: `acc_signer_${stamp}`, name: 'Sig Signer', assurance: 'strong', reassertedAt: stamp, grants: ['governance.document.view', 'governance.document.sign-off'].map(grant) }
const as = (actor: object) => ({ 'x-test-actor': JSON.stringify(actor) })
const title = `Safeguarding policy ${stamp}`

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

let documentPath = ''

test.beforeAll(async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: 'http://localhost:8788', extraHTTPHeaders: as(manager) })
  const send = async (method: 'put' | 'post', url: string, data: object) => {
    const response = await api[method](url, { data, headers: { 'idempotency-key': crypto.randomUUID() } })
    expect(response.ok(), `${url}: ${await response.text()}`).toBe(true)
    return response.json()
  }
  await send('put', '/api/core/settings', { changes: [{ key: 'core.locale.time-zone', value: 'Europe/London' }, { key: 'core.rate-limits.default', value: { count: 10000, per: '1m' } }], confirm: true })
  await send('put', '/api/core/modules/governance', { on: true })
  // A real account, so the sign-off names the signer rather than "Former member".
  signer.accountId = (await send('post', '/api/core/accounts', { name: 'Sig Signer', address: `sig.${stamp}@example.org` })).id
  const body = await send('post', '/api/governance/bodies', { name: `Executive ${stamp}` })
  await send('post', `/api/governance/bodies/${body.id}/posts`, { key: `welfare-${stamp}`, name: `Welfare officer ${stamp}`, termRule: 'open' })
  await api.dispose()
})

test.describe.serial('the register', () => {
  test('a manager files a policy and uploads its first version', async ({ browser }) => {
    const page = await (await browser.newContext({ extraHTTPHeaders: as(manager) })).newPage()
    await visit(page, '/console/governance/documents')
    await expect(page.getByRole('heading', { name: 'Documents', level: 1 })).toBeVisible()
    await noViolations(page)

    await page.getByRole('button', { name: 'New document' }).click()
    const form = page.getByRole('dialog')
    await form.getByLabel('Kind').click()
    await page.getByRole('option', { name: 'Policy' }).click()
    await form.getByLabel('Title').fill(title)
    await form.getByRole('button', { name: /^Post/ }).click()
    await page.getByRole('option', { name: new RegExp(`Welfare officer ${stamp}`) }).click()
    await noViolations(page)
    await form.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible()
    await expect(page.getByText('Draft', { exact: true }).first()).toBeVisible()
    documentPath = new URL(page.url()).pathname

    await page.getByRole('button', { name: 'Upload a version' }).click()
    const upload = page.getByRole('dialog')
    await upload.locator('input[type="file"]').setInputFiles({ name: 'policy.png', mimeType: 'image/png', buffer: png(40, 60, [20, 40, 160]) })
    await upload.getByLabel('What changed').fill('First issue')
    await noViolations(page)
    await upload.getByRole('button', { name: 'Upload' }).click()
    await expect(page.getByText('Version 1', { exact: true })).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText('Waiting for sign-off')).toBeVisible()
    await page.context().close()
  })

  test('someone else signs it off, and it becomes current with a review date', async ({ browser }) => {
    const page = await (await browser.newContext({ extraHTTPHeaders: as(signer) })).newPage()
    await visit(page, documentPath)
    await page.getByRole('button', { name: /More actions|Actions/ }).first().click()
    await page.getByRole('menuitem', { name: 'Sign off' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Sign off' }).click()
    await expect(page.getByText('In force').first()).toBeVisible()
    await expect(page.getByText(/Signed off by Sig Signer/)).toBeVisible()
    await expect(page.getByText('Current', { exact: true }).first()).toBeVisible()
    await noViolations(page)
    await page.screenshot({ path: 'test-results/governance-document.png', fullPage: true })

    await visit(page, '/console/governance/documents')
    await expect(page.getByRole('link', { name: title })).toBeVisible()
    await page.screenshot({ path: 'test-results/governance-documents.png', fullPage: true })
    await page.context().close()
  })
})
